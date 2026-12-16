import { Router } from 'express';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticate, AuthRequest } from '../middleware/auth';

const router = Router();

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
        res.json({ notifications: [], unreadCount: 0 });
        return;
      }
      residentFilter = { residentId: resident.id };
    }

    const notifications = await prisma.notification.findMany({
      where: residentFilter,
      include: {
        resident: {
          select: { id: true, fullName: true, employeeId: true, email: true }
        }
      },
      orderBy: { createdAt: 'desc' },
      take: 50
    });

    const unreadCount = notifications.filter((n) => !n.isRead).length;
    res.json({ notifications, unreadCount });
  })
);

router.patch(
  '/read-all',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    if (req.user!.role === 'RESIDENT') {
      const resident = await prisma.resident.findUnique({
        where: { userId: req.user!.userId }
      });
      if (resident) {
        await prisma.notification.updateMany({
          where: { residentId: resident.id, isRead: false },
          data: { isRead: true }
        });
      }
    } else {
      await prisma.notification.updateMany({
        where: { isRead: false },
        data: { isRead: true }
      });
    }
    res.json({ ok: true });
  })
);

router.patch(
  '/:id/read',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const notif = await prisma.notification.findUnique({
      where: { id: String(req.params.id) },
      include: { resident: true }
    });
    if (!notif) {
      throw new AppError('Notification not found', 404, 'NOTIFICATION_NOT_FOUND');
    }
    if (
      req.user!.role === 'RESIDENT' &&
      notif.resident.userId !== req.user!.userId
    ) {
      throw new AppError('Access denied', 403, 'FORBIDDEN');
    }

    const updated = await prisma.notification.update({
      where: { id: notif.id },
      data: { isRead: true }
    });
    res.json({ notification: updated });
  })
);

export default router;
