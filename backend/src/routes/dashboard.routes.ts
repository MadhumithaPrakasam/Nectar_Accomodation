import { Router } from 'express';
import { prisma } from '../config/prisma';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

router.get(
  '/',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const isResident = req.user!.role === 'RESIDENT';

    if (isResident) {
      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.userId },
        include: {
          allocations: {
            where: { status: 'ACTIVE' },
            include: {
              bed: {
                include: {
                  room: { include: { floor: { include: { building: true } } } }
                }
              }
            }
          },
          monthlyCharges: { orderBy: { billingMonth: 'desc' }, take: 3 },
          maintenanceRequests: { orderBy: { createdAt: 'desc' }, take: 5 }
        }
      });

      res.json({
        role: 'RESIDENT',
        resident: resident
          ? {
              ...resident,
              allocations: resident.allocations.map((a) => ({
                ...a,
                handoverChecklist: JSON.parse(a.handoverChecklist || '{}')
              }))
            }
          : null
      });
      return;
    }

    const now = new Date();
    const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
    const in60Days = new Date(now.getTime() + 60 * 24 * 60 * 60 * 1000);

    const [buildings, openMaintenance, upcomingAllocCheckouts, upcomingContractExpiries, docAlerts, pendingCharges] =
      await Promise.all([
        prisma.building.findMany({
          include: {
            floors: {
              include: {
                rooms: {
                  include: { beds: true }
                }
              }
            }
          },
          orderBy: { code: 'asc' }
        }),
        prisma.maintenanceRequest.findMany({
          where: { status: { in: ['OPEN', 'ASSIGNED', 'IN_PROGRESS'] } },
          include: {
            room: { include: { floor: { include: { building: true } } } }
          },
          orderBy: { createdAt: 'desc' },
          take: 8
        }),
        prisma.allocation.findMany({
          where: {
            status: 'ACTIVE',
            checkOutDate: { gte: now, lte: in30Days }
          },
          include: {
            resident: true,
            bed: { include: { room: { include: { floor: { include: { building: true } } } } } }
          },
          orderBy: { checkOutDate: 'asc' }
        }),
        prisma.resident.findMany({
          where: {
            contractEndDate: { gte: now, lte: in30Days },
            allocations: { some: { status: 'ACTIVE' } }
          },
          include: {
            allocations: {
              where: { status: 'ACTIVE' },
              include: {
                bed: { include: { room: { include: { floor: { include: { building: true } } } } } }
              }
            }
          },
          orderBy: { contractEndDate: 'asc' }
        }),
        prisma.resident.count({
          where: {
            OR: [{ visaExpiryDate: { lte: in60Days } }, { idExpiryDate: { lte: in60Days } }]
          }
        }),
        prisma.monthlyCharge.aggregate({
          where: { status: 'PENDING' },
          _sum: { totalAmount: true },
          _count: true
        })
      ]);

    let totalBeds = 0;
    let occupiedBeds = 0;
    let vacantBeds = 0;
    let maintenanceBeds = 0;

    const buildingStats = buildings.map((b) => {
      const beds = b.floors.flatMap((f) => f.rooms.flatMap((r) => r.beds));
      const bTotal = beds.length;
      const bOccupied = beds.filter((bed) => bed.status === 'OCCUPIED').length;
      const bVacant = beds.filter((bed) => bed.status === 'AVAILABLE').length;
      const bMaint = beds.filter((bed) => bed.status === 'UNDER_MAINTENANCE').length;

      totalBeds += bTotal;
      occupiedBeds += bOccupied;
      vacantBeds += bVacant;
      maintenanceBeds += bMaint;

      return {
        id: b.id,
        code: b.code,
        name: b.name,
        genderPolicy: b.genderPolicy,
        totalBeds: bTotal,
        occupiedBeds: bOccupied,
        vacantBeds: bVacant,
        maintenanceBeds: bMaint,
        occupancyPct: bTotal > 0 ? Math.round((bOccupied / bTotal) * 1000) / 10 : 0
      };
    });

    // Combine explicit scheduled check-outs and contract end dates within 30 days
    const upcomingCheckouts = [
      ...upcomingAllocCheckouts.map((a) => ({
        residentId: a.resident.id,
        fullName: a.resident.fullName,
        employeeId: a.resident.employeeId,
        department: a.resident.department,
        buildingCode: a.bed.room.floor.building.code,
        roomNumber: a.bed.room.roomNumber,
        bedLabel: a.bed.bedLabel,
        expectedDate: a.checkOutDate!,
        source: 'SCHEDULED_CHECKOUT'
      })),
      ...upcomingContractExpiries
        .filter((r) => !upcomingAllocCheckouts.some((a) => a.residentId === r.id))
        .map((r) => {
          const active = r.allocations[0];
          return {
            residentId: r.id,
            fullName: r.fullName,
            employeeId: r.employeeId,
            department: r.department,
            buildingCode: active?.bed.room.floor.building.code ?? '-',
            roomNumber: active?.bed.room.roomNumber ?? '-',
            bedLabel: active?.bed.bedLabel ?? '-',
            expectedDate: r.contractEndDate,
            source: 'CONTRACT_END'
          };
        })
    ].sort((a, b) => new Date(a.expectedDate).getTime() - new Date(b.expectedDate).getTime());

    res.json({
      role: req.user!.role,
      summary: {
        totalBeds,
        occupiedBeds,
        vacantBeds,
        maintenanceBeds,
        overallOccupancyPct:
          totalBeds > 0 ? Math.round((occupiedBeds / totalBeds) * 1000) / 10 : 0,
        openMaintenanceCount: openMaintenance.length,
        upcomingCheckoutsCount: upcomingCheckouts.length,
        documentExpiryAlertsCount: docAlerts,
        pendingBillingCount: pendingCharges._count,
        pendingBillingAmount: pendingCharges._sum.totalAmount ?? 0
      },
      buildingStats,
      upcomingCheckouts,
      openMaintenance
    });
  })
);

export default router;
