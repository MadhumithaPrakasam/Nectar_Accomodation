import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticate, authorize } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import {
  forecastOccupancy,
  naturalLanguageSearch,
  recommendBestBeds
} from '../services/ai.service';

const router = Router();

const recommendSchema = z.object({
  residentId: z.string().optional(),
  gender: z.enum(['MALE', 'FEMALE']).optional(),
  department: z.string().optional(),
  shiftTiming: z.enum(['DAY', 'NIGHT', 'ROTATIONAL']).optional(),
  preferredRoomType: z.enum(['SINGLE', 'DOUBLE', 'SHARED_4', 'STUDIO']).optional(),
  checkInDate: z.string().optional()
});

const nlSearchSchema = z.object({
  query: z.string().min(2, 'Please enter a search query')
});

const hiringPlanSchema = z.object({
  department: z.string().min(2),
  targetMonth: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Format must be YYYY-MM'),
  expectedHeadcount: z.number().int().min(1).max(500),
  notes: z.string().optional()
});

router.post(
  '/recommend-bed',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(recommendSchema),
  asyncHandler(async (req, res) => {
    const result = await recommendBestBeds(req.body);
    res.json(result);
  })
);

router.post(
  '/nl-search',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(nlSearchSchema),
  asyncHandler(async (req, res) => {
    const result = await naturalLanguageSearch(req.body.query);
    res.json(result);
  })
);

router.get(
  '/forecast',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  asyncHandler(async (req, res) => {
    const months = req.query.months ? Math.min(6, Math.max(1, Number(req.query.months))) : 3;
    const result = await forecastOccupancy(months);
    res.json(result);
  })
);

router.get(
  '/hiring-plans',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  asyncHandler(async (_req, res) => {
    const plans = await prisma.hiringPlan.findMany({ orderBy: { targetMonth: 'asc' } });
    res.json({ plans });
  })
);

router.post(
  '/hiring-plans',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(hiringPlanSchema),
  asyncHandler(async (req, res) => {
    const plan = await prisma.hiringPlan.create({ data: req.body });
    res.status(201).json({ plan });
  })
);

router.delete(
  '/hiring-plans/:id',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  asyncHandler(async (req, res) => {
    await prisma.hiringPlan.delete({ where: { id: String(req.params.id) } });
    res.status(204).send();
  })
);

export default router;
