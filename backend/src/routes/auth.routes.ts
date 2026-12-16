import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticate, authorize, AuthRequest, UserRole } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  fullName: z.string().min(2, 'Full name is required')
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

function signToken(user: { id: string; email: string; role: string; fullName: string }) {
  return jwt.sign(
    {
      userId: user.id,
      email: user.email,
      role: user.role as UserRole,
      fullName: user.fullName
    },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
  );
}

router.post(
  '/register',
  validateBody(registerSchema),
  asyncHandler(async (req, res) => {
    const { email, password, fullName } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
    if (existing) {
      throw new AppError('An account with this email already exists.', 409, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: normalizedEmail,
          passwordHash,
          fullName: fullName.trim(),
          role: 'RESIDENT'
        }
      });

      // Automatically link to an existing Resident record if HR pre-created their profile
      const matchingResident = await tx.resident.findUnique({
        where: { email: normalizedEmail }
      });
      if (matchingResident && !matchingResident.userId) {
        await tx.resident.update({
          where: { id: matchingResident.id },
          data: { userId: created.id }
        });
      }

      return created;
    });

    const token = signToken(user);
    res.status(201).json({
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role
      }
    });
  })
);

router.post(
  '/login',
  validateBody(loginSchema),
  asyncHandler(async (req, res) => {
    const { email, password } = req.body;
    const normalizedEmail = email.toLowerCase().trim();

    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      include: { resident: true }
    });

    if (!user) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
    }

    const token = signToken(user);
    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.fullName,
        role: user.role,
        residentId: user.resident?.id ?? null
      }
    });
  })
);

router.get(
  '/me',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        createdAt: true,
        resident: {
          include: {
            allocations: {
              where: { status: 'ACTIVE' },
              include: {
                bed: {
                  include: {
                    room: {
                      include: {
                        floor: { include: { building: true } }
                      }
                    }
                  }
                }
              }
            }
          }
        }
      }
    });

    if (!user) {
      throw new AppError('User account not found', 404, 'USER_NOT_FOUND');
    }
    res.json({ user });
  })
);

router.get(
  '/users',
  authenticate,
  authorize('ADMIN'),
  asyncHandler(async (_req, res) => {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        fullName: true,
        role: true,
        createdAt: true
      },
      orderBy: { createdAt: 'desc' }
    });
    res.json({ users });
  })
);

const updateProfileSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters'),
  phone: z.string().min(5).optional(),
  shiftTiming: z.enum(['DAY', 'NIGHT', 'ROTATIONAL']).optional(),
  worksite: z.string().min(2).optional()
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(6, 'New password must be at least 6 characters')
});

router.patch(
  '/profile',
  authenticate,
  validateBody(updateProfileSchema),
  asyncHandler(async (req: AuthRequest, res) => {
    const { fullName, phone, shiftTiming, worksite } = req.body;

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: req.user!.userId },
        data: { fullName: fullName.trim() },
        select: { id: true, email: true, fullName: true, role: true }
      });

      const resident = await tx.resident.findUnique({
        where: { userId: req.user!.userId }
      });
      if (resident) {
        await tx.resident.update({
          where: { id: resident.id },
          data: {
            fullName: fullName.trim(),
            ...(phone ? { phone: phone.trim() } : {}),
            ...(shiftTiming ? { shiftTiming } : {}),
            ...(worksite ? { worksite: worksite.trim() } : {})
          }
        });
      }

      return user;
    });

    res.json({ user: updated });
  })
);

router.post(
  '/change-password',
  authenticate,
  validateBody(changePasswordSchema),
  asyncHandler(async (req: AuthRequest, res) => {
    const { currentPassword, newPassword } = req.body;
    const user = await prisma.user.findUnique({
      where: { id: req.user!.userId }
    });
    if (!user) {
      throw new AppError('User account not found', 404, 'USER_NOT_FOUND');
    }

    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      throw new AppError('Current password is incorrect.', 400, 'INVALID_PASSWORD');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash }
    });

    res.json({ ok: true, message: 'Password updated successfully.' });
  })
);

export default router;
