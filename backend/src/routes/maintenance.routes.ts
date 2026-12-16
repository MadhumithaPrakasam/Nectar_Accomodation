import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

const createMaintenanceSchema = z.object({
  roomId: z.string().min(1),
  bedId: z.string().nullable().optional(),
  title: z.string().min(3),
  description: z.string().min(5),
  category: z.enum(['PLUMBING', 'ELECTRICAL', 'HVAC', 'FURNITURE', 'CLEANING', 'OTHER']),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).default('MEDIUM')
});

const updateMaintenanceSchema = z.object({
  status: z.enum(['OPEN', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']).optional(),
  priority: z.enum(['LOW', 'MEDIUM', 'HIGH', 'URGENT']).optional(),
  assignedTechnician: z.string().nullable().optional(),
  resolutionNotes: z.string().nullable().optional()
});

router.get(
  '/',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const isResident = req.user!.role === 'RESIDENT';

    let whereClause: Record<string, unknown> | undefined;
    if (isResident) {
      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.userId },
        include: {
          allocations: {
            where: { status: 'ACTIVE' },
            include: { bed: true }
          }
        }
      });

      const activeRoomIds = resident?.allocations.map((a) => a.bed.roomId) ?? [];
      whereClause = {
        OR: [
          { reportedByUserId: req.user!.userId },
          ...(resident ? [{ residentId: resident.id }] : []),
          ...(activeRoomIds.length > 0 ? [{ roomId: { in: activeRoomIds } }] : [])
        ]
      };
    }

    const requests = await prisma.maintenanceRequest.findMany({
      where: whereClause,
      include: {
        room: {
          include: { floor: { include: { building: true } } }
        },
        bed: true,
        resident: { select: { id: true, fullName: true, employeeId: true } },
        reportedByUser: { select: { id: true, fullName: true, role: true } }
      },
      orderBy: [{ createdAt: 'desc' }]
    });

    res.json({ requests });
  })
);

router.post(
  '/',
  authenticate,
  validateBody(createMaintenanceSchema),
  asyncHandler(async (req: AuthRequest, res) => {
    const { roomId, bedId, title, description, category, priority } = req.body;

    const room = await prisma.room.findUnique({ where: { id: roomId } });
    if (!room) throw new AppError('Room not found', 404, 'ROOM_NOT_FOUND');

    const resident = await prisma.resident.findUnique({
      where: { userId: req.user!.userId }
    });

    const created = await prisma.maintenanceRequest.create({
      data: {
        roomId,
        bedId: bedId || null,
        residentId: resident?.id || null,
        reportedByUserId: req.user!.userId,
        title: title.trim(),
        description: description.trim(),
        category,
        priority,
        status: 'OPEN'
      },
      include: {
        room: { include: { floor: { include: { building: true } } } },
        bed: true
      }
    });

    res.status(201).json({ request: created });
  })
);

router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(updateMaintenanceSchema),
  asyncHandler(async (req, res) => {
    const existing = await prisma.maintenanceRequest.findUnique({
      where: { id: String(req.params.id) }
    });
    if (!existing) {
      throw new AppError('Maintenance request not found', 404, 'MAINTENANCE_NOT_FOUND');
    }

    const { status, priority, assignedTechnician, resolutionNotes } = req.body;
    let nextStatus = status ?? existing.status;

    // Auto-advance OPEN -> ASSIGNED if technician is assigned without explicit status
    if (!status && assignedTechnician && existing.status === 'OPEN') {
      nextStatus = 'ASSIGNED';
    }

    const resolvedAt =
      nextStatus === 'RESOLVED' || nextStatus === 'CLOSED'
        ? existing.resolvedAt ?? new Date()
        : null;

    const updated = await prisma.maintenanceRequest.update({
      where: { id: existing.id },
      data: {
        status: nextStatus,
        ...(priority ? { priority } : {}),
        ...(assignedTechnician !== undefined ? { assignedTechnician } : {}),
        ...(resolutionNotes !== undefined ? { resolutionNotes } : {}),
        resolvedAt
      },
      include: {
        room: { include: { floor: { include: { building: true } } } },
        bed: true,
        resident: { select: { id: true, fullName: true, employeeId: true } }
      }
    });

    res.json({ request: updated });
  })
);

export default router;
