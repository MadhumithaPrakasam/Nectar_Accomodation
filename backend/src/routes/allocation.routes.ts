import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  checkOutAllocation,
  createAllocation,
  transferAllocation
} from '../services/allocation.service';

const router = Router();

const handoverSchema = z
  .object({
    keysIssued: z.boolean().optional(),
    keyCount: z.number().int().min(0).optional(),
    mattress: z.boolean().optional(),
    desk: z.boolean().optional(),
    chair: z.boolean().optional(),
    wardrobe: z.boolean().optional(),
    conditionOnCheckIn: z.string().optional(),
    conditionOnCheckOut: z.string().optional(),
    notes: z.string().optional()
  })
  .optional();

const createAllocationSchema = z.object({
  residentId: z.string().min(1),
  bedId: z.string().min(1),
  checkInDate: z.string().min(4),
  checkOutDate: z.string().nullable().optional(),
  status: z.enum(['ACTIVE', 'RESERVED']).optional(),
  monthlyRent: z.number().positive().optional(),
  handoverChecklist: handoverSchema,
  notes: z.string().optional()
});

const checkOutSchema = z.object({
  checkOutDate: z.string().min(4),
  handoverChecklist: handoverSchema,
  notes: z.string().optional()
});

const transferSchema = z.object({
  targetBedId: z.string().min(1),
  transferDate: z.string().min(4),
  handoverChecklist: handoverSchema,
  notes: z.string().optional()
});

router.get(
  '/',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const isResident = req.user!.role === 'RESIDENT';

    let residentFilter: { residentId?: string } = {};
    if (isResident) {
      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.userId }
      });
      if (!resident) {
        res.json({ allocations: [] });
        return;
      }
      residentFilter = { residentId: resident.id };
    }

    const allocations = await prisma.allocation.findMany({
      where: residentFilter,
      include: {
        resident: true,
        bed: {
          include: {
            room: {
              include: { floor: { include: { building: true } } }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    res.json({
      allocations: allocations.map((a) => ({
        ...a,
        handoverChecklist: JSON.parse(a.handoverChecklist || '{}')
      }))
    });
  })
);

router.post(
  '/',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(createAllocationSchema),
  asyncHandler(async (req: AuthRequest, res) => {
    const allocation = await createAllocation({
      ...req.body,
      createdById: req.user!.userId
    });
    res.status(201).json({
      allocation: {
        ...allocation,
        handoverChecklist: JSON.parse(allocation.handoverChecklist || '{}')
      }
    });
  })
);

router.post(
  '/:id/checkout',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(checkOutSchema),
  asyncHandler(async (req, res) => {
    const allocation = await checkOutAllocation(String(req.params.id), req.body);
    res.json({
      allocation: {
        ...allocation,
        handoverChecklist: JSON.parse(allocation.handoverChecklist || '{}')
      }
    });
  })
);

router.post(
  '/:id/transfer',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(transferSchema),
  asyncHandler(async (req: AuthRequest, res) => {
    const allocation = await transferAllocation(String(req.params.id), {
      ...req.body,
      performedById: req.user!.userId
    });
    res.json({
      allocation: {
        ...allocation,
        handoverChecklist: JSON.parse(allocation.handoverChecklist || '{}')
      }
    });
  })
);

export default router;
