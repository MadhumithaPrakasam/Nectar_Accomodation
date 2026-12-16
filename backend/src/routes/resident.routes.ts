import { Router } from 'express';
import multer from 'multer';
import * as XLSX from 'xlsx';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';
import { authenticate, authorize, AuthRequest } from '../middleware/auth';
import { validateBody } from '../middleware/validate';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });

const residentSchema = z.object({
  employeeId: z.string().min(2),
  fullName: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(5),
  department: z.string().min(2),
  nationality: z.string().min(2),
  gender: z.enum(['MALE', 'FEMALE']),
  shiftTiming: z.enum(['DAY', 'NIGHT', 'ROTATIONAL']).default('DAY'),
  worksite: z.string().min(2).default('HQ Campus'),
  contractStartDate: z.string(),
  contractEndDate: z.string(),
  visaExpiryDate: z.string().nullable().optional(),
  idExpiryDate: z.string().nullable().optional()
});

function getDocAlertLevel(expiryDate: Date | null): 'EXPIRED' | 'EXPIRING_SOON' | 'VALID' | 'NONE' {
  if (!expiryDate) return 'NONE';
  const now = new Date();
  const diffDays = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 'EXPIRED';
  if (diffDays <= 60) return 'EXPIRING_SOON';
  return 'VALID';
}

router.get(
  '/',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const isResident = req.user!.role === 'RESIDENT';

    const residents = await prisma.resident.findMany({
      where: isResident ? { userId: req.user!.userId } : undefined,
      include: {
        allocations: {
          where: { status: { in: ['ACTIVE', 'RESERVED'] } },
          include: {
            bed: {
              include: {
                room: { include: { floor: { include: { building: true } } } }
              }
            }
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    });

    const enriched = residents.map((r) => ({
      ...r,
      visaAlert: getDocAlertLevel(r.visaExpiryDate),
      idAlert: getDocAlertLevel(r.idExpiryDate),
      activeAllocation: r.allocations[0] ?? null
    }));

    res.json({ residents: enriched });
  })
);

router.post(
  '/',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(residentSchema),
  asyncHandler(async (req, res) => {
    const body = req.body;
    const contractStart = new Date(body.contractStartDate);
    const contractEnd = new Date(body.contractEndDate);

    if (contractEnd < contractStart) {
      throw new AppError(
        'Contract end date cannot be earlier than contract start date.',
        400,
        'INVALID_CONTRACT_DATES'
      );
    }

    const normalizedEmail = body.email.toLowerCase().trim();
    const matchingUser = await prisma.user.findUnique({ where: { email: normalizedEmail } });

    const resident = await prisma.resident.create({
      data: {
        userId: matchingUser ? matchingUser.id : null,
        employeeId: body.employeeId.trim(),
        fullName: body.fullName.trim(),
        email: normalizedEmail,
        phone: body.phone.trim(),
        department: body.department.trim(),
        nationality: body.nationality.trim(),
        gender: body.gender,
        shiftTiming: body.shiftTiming,
        worksite: body.worksite.trim(),
        contractStartDate: contractStart,
        contractEndDate: contractEnd,
        visaExpiryDate: body.visaExpiryDate ? new Date(body.visaExpiryDate) : null,
        idExpiryDate: body.idExpiryDate ? new Date(body.idExpiryDate) : null
      }
    });

    res.status(201).json({ resident });
  })
);

router.patch(
  '/:id',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  validateBody(residentSchema.partial()),
  asyncHandler(async (req, res) => {
    const existing = await prisma.resident.findUnique({ where: { id: String(req.params.id) } });
    if (!existing) throw new AppError('Resident not found', 404, 'RESIDENT_NOT_FOUND');

    const body = req.body;
    const start = body.contractStartDate
      ? new Date(body.contractStartDate)
      : existing.contractStartDate;
    const end = body.contractEndDate ? new Date(body.contractEndDate) : existing.contractEndDate;

    if (end < start) {
      throw new AppError(
        'Contract end date cannot be earlier than contract start date.',
        400,
        'INVALID_CONTRACT_DATES'
      );
    }

    const updated = await prisma.resident.update({
      where: { id: existing.id },
      data: {
        ...body,
        ...(body.email ? { email: body.email.toLowerCase().trim() } : {}),
        ...(body.contractStartDate ? { contractStartDate: start } : {}),
        ...(body.contractEndDate ? { contractEndDate: end } : {}),
        ...(body.visaExpiryDate !== undefined
          ? { visaExpiryDate: body.visaExpiryDate ? new Date(body.visaExpiryDate) : null }
          : {}),
        ...(body.idExpiryDate !== undefined
          ? { idExpiryDate: body.idExpiryDate ? new Date(body.idExpiryDate) : null }
          : {})
      }
    });

    res.json({ resident: updated });
  })
);

router.get(
  '/expiry-alerts',
  authenticate,
  asyncHandler(async (req: AuthRequest, res) => {
    const isResident = req.user!.role === 'RESIDENT';
    const threshold = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);

    const residents = await prisma.resident.findMany({
      where: {
        ...(isResident ? { userId: req.user!.userId } : {}),
        OR: [
          { visaExpiryDate: { lte: threshold } },
          { idExpiryDate: { lte: threshold } }
        ]
      },
      orderBy: { visaExpiryDate: 'asc' }
    });

    const alerts = residents.map((r) => ({
      residentId: r.id,
      employeeId: r.employeeId,
      fullName: r.fullName,
      department: r.department,
      visaExpiryDate: r.visaExpiryDate,
      visaAlert: getDocAlertLevel(r.visaExpiryDate),
      idExpiryDate: r.idExpiryDate,
      idAlert: getDocAlertLevel(r.idExpiryDate)
    }));

    res.json({ alerts });
  })
);

router.get(
  '/import/template',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  asyncHandler(async (_req, res) => {
    const csv = [
      'employeeId,fullName,email,phone,department,nationality,gender,shiftTiming,worksite,contractStartDate,contractEndDate,visaExpiryDate,idExpiryDate',
      'EMP-2001,Aarav Patel,aarav.patel@nectarcorp.com,+971501112233,Engineering,India,MALE,DAY,HQ Campus,2026-12-01,2027-11-30,2027-02-15,2027-08-01',
      'EMP-2002,Lina Hassan,lina.hassan@nectarcorp.com,+971504445566,Operations,Egypt,FEMALE,DAY,Plant East,2026-12-01,2027-06-30,2027-01-10,2027-09-15'
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="residents_import_template.csv"');
    res.send(csv);
  })
);

router.post(
  '/import',
  authenticate,
  authorize('ADMIN', 'MANAGER'),
  upload.single('file'),
  asyncHandler(async (req, res) => {
    if (!req.file) {
      throw new AppError('Please upload an Excel (.xlsx/.xls) or CSV file.', 400, 'FILE_REQUIRED');
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellDates: true });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      throw new AppError('Uploaded workbook contains no sheets.', 400, 'EMPTY_WORKBOOK');
    }

    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(workbook.Sheets[firstSheetName]);
    if (rows.length === 0) {
      throw new AppError('Uploaded file contains no data rows.', 400, 'EMPTY_SHEET');
    }

    let createdCount = 0;
    const errors: Array<{ row: number; employeeId?: string; message: string }> = [];

    for (let idx = 0; idx < rows.length; idx++) {
      const row = rows[idx];
      const rowNum = idx + 2; // 1-indexed + header row

      try {
        const parsed = residentSchema.parse({
          employeeId: String(row.employeeId || '').trim(),
          fullName: String(row.fullName || '').trim(),
          email: String(row.email || '').trim().toLowerCase(),
          phone: String(row.phone || '').trim(),
          department: String(row.department || '').trim(),
          nationality: String(row.nationality || '').trim(),
          gender: String(row.gender || '').trim().toUpperCase(),
          shiftTiming: String(row.shiftTiming || 'DAY').trim().toUpperCase(),
          worksite: String(row.worksite || 'HQ Campus').trim(),
          contractStartDate:
            row.contractStartDate instanceof Date
              ? row.contractStartDate.toISOString()
              : String(row.contractStartDate || ''),
          contractEndDate:
            row.contractEndDate instanceof Date
              ? row.contractEndDate.toISOString()
              : String(row.contractEndDate || ''),
          visaExpiryDate: row.visaExpiryDate
            ? row.visaExpiryDate instanceof Date
              ? row.visaExpiryDate.toISOString()
              : String(row.visaExpiryDate)
            : null,
          idExpiryDate: row.idExpiryDate
            ? row.idExpiryDate instanceof Date
              ? row.idExpiryDate.toISOString()
              : String(row.idExpiryDate)
            : null
        });

        const start = new Date(parsed.contractStartDate);
        const end = new Date(parsed.contractEndDate);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
          throw new Error('Invalid contractStartDate / contractEndDate');
        }

        const existing = await prisma.resident.findFirst({
          where: { OR: [{ employeeId: parsed.employeeId }, { email: parsed.email }] }
        });
        if (existing) {
          throw new Error(`Duplicate employeeId (${parsed.employeeId}) or email (${parsed.email})`);
        }

        const matchingUser = await prisma.user.findUnique({
          where: { email: parsed.email }
        });

        await prisma.resident.create({
          data: {
            userId: matchingUser ? matchingUser.id : null,
            employeeId: parsed.employeeId,
            fullName: parsed.fullName,
            email: parsed.email,
            phone: parsed.phone,
            department: parsed.department,
            nationality: parsed.nationality,
            gender: parsed.gender,
            shiftTiming: parsed.shiftTiming,
            worksite: parsed.worksite,
            contractStartDate: start,
            contractEndDate: end,
            visaExpiryDate: parsed.visaExpiryDate ? new Date(parsed.visaExpiryDate) : null,
            idExpiryDate: parsed.idExpiryDate ? new Date(parsed.idExpiryDate) : null
          }
        });
        createdCount += 1;
      } catch (err) {
        errors.push({
          row: rowNum,
          employeeId: row.employeeId ? String(row.employeeId) : undefined,
          message: err instanceof Error ? err.message : 'Invalid row data'
        });
      }
    }

    res.status(200).json({
      totalRows: rows.length,
      createdCount,
      skippedCount: errors.length,
      errors
    });
  })
);

export default router;
