import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { generateMonthlyStatements, updateMonthlyCharge } from '../services/billing.service';

const router = Router();

const generateSchema = z.object({
  billingMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Format must be YYYY-MM'),
  defaultUtilityCharge: z.number().min(0).default(0)
});

const updateChargeSchema = z.object({
  utilityCharge: z.number().min(0).optional(),
  deductionAmount: z.number().min(0).optional(),
  deductionReason: z.string().nullable().optional(),
  status: z.enum(['PENDING', 'PAID', 'DEDUCTED_FROM_PAYROLL']).optional()
});

router.get(
  '/statements',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const isResident = req.user!.role === 'RESIDENT';
    const { billingMonth, status } = req.query;

    let residentIdFilter: string | undefined;
    if (isResident) {
      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.userId }
      });
      if (!resident) {
        res.json({ statements: [] });
        return;
      }
      residentIdFilter = resident.id;
    }

    const statements = await prisma.monthlyCharge.findMany({
      where: {
        ...(residentIdFilter ? { residentId: residentIdFilter } : {}),
        ...(billingMonth ? { billingMonth: String(billingMonth) } : {}),
        ...(status ? { status: String(status) } : {})
      },
      include: {
        resident: true,
        allocation: {
          include: {
            bed: {
              include: {
                room: { include: { floor: { include: { building: true } } } }
              }
            }
          }
        }
      },
      orderBy: [{ billingMonth: 'desc' }, { generatedAt: 'desc' }]
    });

    res.json({ statements });
  })
);

router.post(
  '/generate',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(generateSchema),
  asyncHandler(async (req, res) => {
    const { billingMonth, defaultUtilityCharge } = req.body;
    const statements = await generateMonthlyStatements(billingMonth, defaultUtilityCharge);
    res.status(201).json({
      billingMonth,
      generatedCount: statements.length,
      statements
    });
  })
);

router.patch(
  '/statements/:id',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(updateChargeSchema),
  asyncHandler(async (req, res) => {
    const updated = await updateMonthlyCharge(String(req.params.id), req.body);
    res.json({ statement: updated });
  })
);

export default router;
