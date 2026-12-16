import { Router } from 'express';
import crypto from 'crypto';
import QRCode from 'qrcode';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticate, authorize } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { searchVacantBeds, syncRoomAndBedStatuses } from '../services/property.service';

const router = Router();

const createBuildingSchema = z.object({
  code: z.string().min(2).max(20),
  name: z.string().min(2),
  address: z.string().min(3),
  genderPolicy: z.enum(['MALE_ONLY', 'FEMALE_ONLY', 'MIXED']).default('MIXED'),
  distanceToWorksiteKm: z.number().min(0).max(200).default(2.0),
  amenities: z.array(z.string()).default([])
});

const createFloorSchema = z.object({
  buildingId: z.string().min(1),
  floorNumber: z.number().int().min(0).max(100),
  label: z.string().min(1)
});

const createRoomSchema = z.object({
  floorId: z.string().min(1),
  roomNumber: z.string().min(1),
  roomType: z.enum(['SINGLE', 'DOUBLE', 'SHARED_4', 'STUDIO']),
  capacity: z.number().int().min(1).max(8),
  monthlyRate: z.number().positive(),
  genderPolicy: z.enum(['MALE', 'FEMALE', 'ANY']).default('ANY'),
  amenities: z.array(z.string()).default([])
});

const updateStatusSchema = z.object({
  status: z.enum(['AVAILABLE', 'OCCUPIED', 'UNDER_MAINTENANCE', 'RESERVED'])
});

router.get(
  '/buildings',
  authenticate,
  asyncHandler(async (_req, res) => {
    const buildings = await prisma.building.findMany({
      include: {
        floors: {
          orderBy: { floorNumber: 'asc' },
          include: {
            rooms: {
              orderBy: { roomNumber: 'asc' },
              include: {
                beds: {
                  orderBy: { bedLabel: 'asc' },
                  include: {
                    allocations: {
                      where: { status: { in: ['ACTIVE', 'RESERVED'] } },
                      include: {
                        resident: {
                          select: {
                            id: true,
                            employeeId: true,
                            fullName: true,
                            department: true,
                            gender: true,
                            shiftTiming: true
                          }
                        }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      },
      orderBy: { code: 'asc' }
    });

    const formatted = buildings.map((b) => {
      const allBeds = b.floors.flatMap((f) => f.rooms.flatMap((r) => r.beds));
      const totalBeds = allBeds.length;
      const occupiedBeds = allBeds.filter((bed) => bed.status === 'OCCUPIED').length;
      const availableBeds = allBeds.filter((bed) => bed.status === 'AVAILABLE').length;
      const maintenanceBeds = allBeds.filter((bed) => bed.status === 'UNDER_MAINTENANCE').length;

      return {
        ...b,
        amenities: JSON.parse(b.amenities || '[]'),
        stats: {
          totalBeds,
          occupiedBeds,
          availableBeds,
          maintenanceBeds,
          occupancyPct: totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 1000) / 10 : 0
        },
        floors: b.floors.map((f) => ({
          ...f,
          rooms: f.rooms.map((r) => ({
            ...r,
            amenities: JSON.parse(r.amenities || '[]')
          }))
        }))
      };
    });

    res.json({ buildings: formatted });
  })
);

router.post(
  '/buildings',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(createBuildingSchema),
  asyncHandler(async (req, res) => {
    const { code, name, address, genderPolicy, distanceToWorksiteKm, amenities } = req.body;
    const building = await prisma.building.create({
      data: {
        code: code.toUpperCase().trim(),
        name: name.trim(),
        address: address.trim(),
        genderPolicy,
        distanceToWorksiteKm,
        amenities: JSON.stringify(amenities)
      }
    });
    res.status(201).json({
      building: { ...building, amenities: JSON.parse(building.amenities) }
    });
  })
);

router.post(
  '/floors',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(createFloorSchema),
  asyncHandler(async (req, res) => {
    const { buildingId, floorNumber, label } = req.body;
    const building = await prisma.building.findUnique({ where: { id: buildingId } });
    if (!building) throw new AppError('Building not found', 404, 'BUILDING_NOT_FOUND');

    const floor = await prisma.floor.create({
      data: { buildingId, floorNumber, label: label.trim() }
    });
    res.status(201).json({ floor });
  })
);

router.post(
  '/rooms',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(createRoomSchema),
  asyncHandler(async (req, res) => {
    const { floorId, roomNumber, roomType, capacity, monthlyRate, genderPolicy, amenities } =
      req.body;
    const floor = await prisma.floor.findUnique({ where: { id: floorId } });
    if (!floor) throw new AppError('Floor not found', 404, 'FLOOR_NOT_FOUND');

    const qrToken = `RM-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;

    const room = await prisma.$transaction(async (tx) => {
      const createdRoom = await tx.room.create({
        data: {
          floorId,
          roomNumber: roomNumber.trim(),
          roomType,
          capacity,
          monthlyRate,
          genderPolicy,
          amenities: JSON.stringify(amenities),
          status: 'AVAILABLE',
          qrToken
        }
      });

      const bedLabels = Array.from({ length: capacity }, (_, idx) => `B${idx + 1}`);
      for (const bedLabel of bedLabels) {
        await tx.bed.create({
          data: {
            roomId: createdRoom.id,
            bedLabel,
            status: 'AVAILABLE'
          }
        });
      }

      return tx.room.findUnique({
        where: { id: createdRoom.id },
        include: { beds: true }
      });
    });

    res.status(201).json({
      room: room ? { ...room, amenities: JSON.parse(room.amenities) } : null
    });
  })
);

router.patch(
  '/rooms/:id/status',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(updateStatusSchema),
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    const room = await prisma.room.findUnique({
      where: { id: String(req.params.id) },
      include: {
        beds: {
          include: {
            allocations: { where: { status: { in: ['ACTIVE', 'RESERVED'] } } }
          }
        }
      }
    });
    if (!room) throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');

    const hasActiveResidents = room.beds.some((b) => b.allocations.length > 0);
    if (status === 'UNDER_MAINTENANCE' && hasActiveResidents) {
      throw new AppError(
        'Cannot mark room UNDER_MAINTENANCE while residents are actively allocated. Transfer or check out residents first.',
        409,
        'ROOM_HAS_ACTIVE_RESIDENTS'
      );
    }

    await prisma.$transaction(async (tx) => {
      await tx.room.update({
        where: { id: room.id },
        data: { status }
      });

      if (status === 'UNDER_MAINTENANCE') {
        await tx.bed.updateMany({
          where: { roomId: room.id },
          data: { status: 'UNDER_MAINTENANCE' }
        });
      } else if (room.status === 'UNDER_MAINTENANCE' && status === 'AVAILABLE') {
        await tx.bed.updateMany({
          where: { roomId: room.id },
          data: { status: 'AVAILABLE' }
        });
        await syncRoomAndBedStatuses(tx, room.id);
      }
    });

    const updated = await prisma.room.findUnique({
      where: { id: room.id },
      include: { beds: true }
    });
    res.json({ room: updated });
  })
);

router.patch(
  '/beds/:id/status',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(updateStatusSchema),
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    const bed = await prisma.bed.findUnique({
      where: { id: String(req.params.id) },
      include: {
        allocations: { where: { status: { in: ['ACTIVE', 'RESERVED'] } } }
      }
    });
    if (!bed) throw new AppError('Bed not found', 404, 'BED_NOT_FOUND');

    if (status === 'UNDER_MAINTENANCE' && bed.allocations.length > 0) {
      throw new AppError(
        'Cannot mark bed UNDER_MAINTENANCE while it has active or reserved allocations.',
        409,
        'BED_HAS_ACTIVE_ALLOCATION'
      );
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.bed.update({
        where: { id: bed.id },
        data: { status }
      });
      await syncRoomAndBedStatuses(tx, bed.roomId);
      return next;
    });

    res.json({ bed: updated });
  })
);

router.get(
  '/beds/search',
  authenticate,
  asyncHandler(async (req, res) => {
    const { buildingId, roomType, gender, amenity, maxRate, checkInDate, checkOutDate } =
      req.query;

    const beds = await searchVacantBeds(prisma, {
      buildingId: buildingId ? String(buildingId) : undefined,
      roomType: roomType ? String(roomType) : undefined,
      gender: gender ? String(gender) : undefined,
      amenity: amenity ? String(amenity) : undefined,
      maxRate: maxRate ? Number(maxRate) : undefined,
      checkInDate: checkInDate ? new Date(String(checkInDate)) : undefined,
      checkOutDate: checkOutDate ? new Date(String(checkOutDate)) : null
    });

    res.json({
      count: beds.length,
      beds: beds.map((b) => ({
        id: b.id,
        bedLabel: b.bedLabel,
        status: b.status,
        roomId: b.room.id,
        roomNumber: b.room.roomNumber,
        roomType: b.room.roomType,
        capacity: b.room.capacity,
        monthlyRate: b.room.monthlyRate,
        genderPolicy: b.room.genderPolicy,
        amenities: JSON.parse(b.room.amenities || '[]'),
        floorLabel: b.room.floor.label,
        buildingId: b.room.floor.building.id,
        buildingCode: b.room.floor.building.code,
        buildingName: b.room.floor.building.name,
        buildingGenderPolicy: b.room.floor.building.genderPolicy,
        distanceToWorksiteKm: b.room.floor.building.distanceToWorksiteKm
      }))
    });
  })
);

router.get(
  '/rooms/qr/:qrToken',
  authenticate,
  asyncHandler(async (req, res) => {
    const room = await prisma.room.findUnique({
      where: { qrToken: String(req.params.qrToken) },
      include: {
        floor: { include: { building: true } },
        beds: { orderBy: { bedLabel: 'asc' } }
      }
    });
    if (!room) {
      throw new AppError('Room QR token is invalid or expired.', 404, 'QR_NOT_FOUND');
    }
    const qrDataUrl = await QRCode.toDataURL(room.qrToken);
    res.json({
      room: {
        ...room,
        amenities: JSON.parse(room.amenities || '[]'),
        qrDataUrl
      }
    });
  })
);

export default router;
