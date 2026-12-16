import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import { dateRangesOverlap, toUtcDayStart } from '../utils/dates';
import {
  evaluateBedEligibility,
  loadBedWithContext,
  syncRoomAndBedStatuses
} from './property.service';
import { sendResidentEmailNotification } from './notification.service';
import { syncAllocationBilling } from './billing.service';

export interface HandoverChecklist {
  keysIssued?: boolean;
  keyCount?: number;
  mattress?: boolean;
  desk?: boolean;
  chair?: boolean;
  wardrobe?: boolean;
  conditionOnCheckIn?: string;
  conditionOnCheckOut?: string;
  notes?: string;
}

export async function createAllocation(input: {
  residentId: string;
  bedId: string;
  checkInDate: string;
  checkOutDate?: string | null;
  status?: 'ACTIVE' | 'RESERVED';
  monthlyRent?: number;
  handoverChecklist?: HandoverChecklist;
  notes?: string;
  createdById?: string;
}) {
  const checkIn = toUtcDayStart(input.checkInDate);
  const checkOut = input.checkOutDate ? toUtcDayStart(input.checkOutDate) : null;

  if (checkOut && checkOut < checkIn) {
    throw new AppError(
      'Check-out date cannot be earlier than check-in date.',
      400,
      'INVALID_DATE_RANGE'
    );
  }

  const allocation = await prisma.$transaction(async (tx) => {
    const resident = await tx.resident.findUnique({
      where: { id: input.residentId },
      include: {
        allocations: {
          where: { status: { in: ['ACTIVE', 'RESERVED'] } }
        }
      }
    });
    if (!resident) {
      throw new AppError('Resident not found', 404, 'RESIDENT_NOT_FOUND');
    }

    // Prevent assigning a resident to two beds on overlapping dates
    for (const existing of resident.allocations) {
      if (dateRangesOverlap(checkIn, checkOut, existing.checkInDate, existing.checkOutDate)) {
        throw new AppError(
          `Resident ${resident.fullName} already has an overlapping allocation (${existing.status}). Transfer or check out first.`,
          409,
          'RESIDENT_ALREADY_ALLOCATED'
        );
      }
    }

    const bed = await loadBedWithContext(tx, input.bedId);
    const policyCheck = evaluateBedEligibility({
      bed,
      residentGender: resident.gender,
      residentId: resident.id,
      checkInDate: checkIn,
      checkOutDate: checkOut
    });

    if (!policyCheck.eligible) {
      throw new AppError(
        policyCheck.reason || 'Bed allocation violates business rules',
        policyCheck.statusCode || 400,
        policyCheck.code || 'POLICY_VIOLATION'
      );
    }

    const created = await tx.allocation.create({
      data: {
        residentId: resident.id,
        bedId: bed.id,
        checkInDate: checkIn,
        checkOutDate: checkOut,
        status: input.status ?? 'ACTIVE',
        monthlyRent: input.monthlyRent ?? bed.room.monthlyRate,
        handoverChecklist: JSON.stringify(
          input.handoverChecklist ?? {
            keysIssued: true,
            keyCount: 1,
            mattress: true,
            desk: true,
            chair: true,
            wardrobe: true,
            conditionOnCheckIn: 'GOOD'
          }
        ),
        notes: input.notes,
        createdById: input.createdById
      },
      include: {
        resident: true,
        bed: {
          include: {
            room: {
              include: { floor: { include: { building: true } } }
            }
          }
        }
      }
    });

    await syncRoomAndBedStatuses(tx, bed.room.id);
    return created;
  });

  await syncAllocationBilling(allocation);

  await sendResidentEmailNotification({
    residentId: allocation.resident.id,
    recipientEmail: allocation.resident.email,
    recipientName: allocation.resident.fullName,
    type: 'ALLOCATION_CONFIRMED',
    buildingCode: allocation.bed.room.floor.building.code,
    buildingName: allocation.bed.room.floor.building.name,
    roomNumber: allocation.bed.room.roomNumber,
    bedLabel: allocation.bed.bedLabel,
    effectiveDate: allocation.checkInDate,
    monthlyRent: allocation.monthlyRent
  });

  return allocation;
}

export async function checkOutAllocation(
  allocationId: string,
  input: {
    checkOutDate: string;
    handoverChecklist?: HandoverChecklist;
    notes?: string;
  }
) {
  const checkOut = toUtcDayStart(input.checkOutDate);

  const updated = await prisma.$transaction(async (tx) => {
    const existing = await tx.allocation.findUnique({
      where: { id: allocationId },
      include: { bed: true }
    });
    if (!existing) {
      throw new AppError('Allocation not found', 404, 'ALLOCATION_NOT_FOUND');
    }
    if (existing.status === 'CHECKED_OUT' || existing.status === 'TRANSFERRED') {
      throw new AppError(
        `Allocation is already ${existing.status}.`,
        409,
        'INVALID_ALLOCATION_STATE'
      );
    }
    if (checkOut < toUtcDayStart(existing.checkInDate)) {
      throw new AppError(
        'Check-out date cannot be earlier than check-in date.',
        400,
        'INVALID_DATE_RANGE'
      );
    }

    const currentChecklist = JSON.parse(existing.handoverChecklist || '{}');
    const mergedChecklist = {
      ...currentChecklist,
      ...(input.handoverChecklist ?? {})
    };

    const next = await tx.allocation.update({
      where: { id: allocationId },
      data: {
        checkOutDate: checkOut,
        status: 'CHECKED_OUT',
        handoverChecklist: JSON.stringify(mergedChecklist),
        notes: input.notes ?? existing.notes
      },
      include: {
        resident: true,
        bed: {
          include: {
            room: { include: { floor: { include: { building: true } } } }
          }
        }
      }
    });

    await syncRoomAndBedStatuses(tx, existing.bed.roomId);
    return next;
  });

  await syncAllocationBilling(updated);

  await sendResidentEmailNotification({
    residentId: updated.resident.id,
    recipientEmail: updated.resident.email,
    recipientName: updated.resident.fullName,
    type: 'CHECKED_OUT',
    buildingCode: updated.bed.room.floor.building.code,
    buildingName: updated.bed.room.floor.building.name,
    roomNumber: updated.bed.room.roomNumber,
    bedLabel: updated.bed.bedLabel,
    effectiveDate: checkOut
  });

  return updated;
}

export async function transferAllocation(
  allocationId: string,
  input: {
    targetBedId: string;
    transferDate: string;
    notes?: string;
    handoverChecklist?: HandoverChecklist;
    performedById?: string;
  }
) {
  const transferDay = toUtcDayStart(input.transferDate);

  const { previous, nextAllocation } = await prisma.$transaction(async (tx) => {
    const current = await tx.allocation.findUnique({
      where: { id: allocationId },
      include: {
        resident: true,
        bed: true
      }
    });

    if (!current) {
      throw new AppError('Allocation not found', 404, 'ALLOCATION_NOT_FOUND');
    }
    if (current.status !== 'ACTIVE' && current.status !== 'RESERVED') {
      throw new AppError(
        `Only ACTIVE or RESERVED allocations can be transferred (current: ${current.status}).`,
        409,
        'INVALID_ALLOCATION_STATE'
      );
    }
    if (current.bedId === input.targetBedId) {
      throw new AppError('Target bed must be different from current bed.', 400, 'SAME_BED_TRANSFER');
    }
    if (transferDay < toUtcDayStart(current.checkInDate)) {
      throw new AppError(
        'Transfer date cannot be earlier than the original check-in date.',
        400,
        'INVALID_DATE_RANGE'
      );
    }

    const targetBed = await loadBedWithContext(tx, input.targetBedId);
    const policyCheck = evaluateBedEligibility({
      bed: targetBed,
      residentGender: current.resident.gender,
      residentId: current.residentId,
      checkInDate: transferDay,
      checkOutDate: null,
      ignoreAllocationId: current.id
    });

    if (!policyCheck.eligible) {
      throw new AppError(
        policyCheck.reason || 'Transfer violates accommodation rules',
        policyCheck.statusCode || 400,
        policyCheck.code || 'POLICY_VIOLATION'
      );
    }

    // Close old allocation as TRANSFERRED on transferDate
    await tx.allocation.update({
      where: { id: current.id },
      data: {
        status: 'TRANSFERRED',
        checkOutDate: transferDay,
        notes: input.notes
          ? `${current.notes ? current.notes + ' | ' : ''}Transferred: ${input.notes}`
          : current.notes
      }
    });

    // Create new ACTIVE allocation on target bed
    const created = await tx.allocation.create({
      data: {
        residentId: current.residentId,
        bedId: targetBed.id,
        checkInDate: transferDay,
        checkOutDate: null,
        status: 'ACTIVE',
        monthlyRent: targetBed.room.monthlyRate,
        handoverChecklist: JSON.stringify(
          input.handoverChecklist ?? {
            keysIssued: true,
            keyCount: 1,
            mattress: true,
            desk: true,
            chair: true,
            wardrobe: true,
            conditionOnCheckIn: 'GOOD'
          }
        ),
        notes: input.notes || `Transferred from bed ${current.bed.bedLabel}`,
        createdById: input.performedById
      },
      include: {
        resident: true,
        bed: {
          include: {
            room: { include: { floor: { include: { building: true } } } }
          }
        }
      }
    });

    await syncRoomAndBedStatuses(tx, current.bed.roomId);
    await syncRoomAndBedStatuses(tx, targetBed.room.id);

    return { previous: current, nextAllocation: created };
  });

  await syncAllocationBilling({
    id: previous.id,
    residentId: previous.residentId,
    monthlyRent: previous.monthlyRent,
    checkInDate: previous.checkInDate,
    checkOutDate: transferDay,
    status: 'TRANSFERRED'
  });
  await syncAllocationBilling(nextAllocation);

  await sendResidentEmailNotification({
    residentId: nextAllocation.resident.id,
    recipientEmail: nextAllocation.resident.email,
    recipientName: nextAllocation.resident.fullName,
    type: 'ROOM_TRANSFERRED',
    buildingCode: nextAllocation.bed.room.floor.building.code,
    buildingName: nextAllocation.bed.room.floor.building.name,
    roomNumber: nextAllocation.bed.room.roomNumber,
    bedLabel: nextAllocation.bed.bedLabel,
    effectiveDate: transferDay,
    monthlyRent: nextAllocation.monthlyRent
  });

  return nextAllocation;
}
