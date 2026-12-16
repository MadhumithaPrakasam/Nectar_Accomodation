import { Prisma, PrismaClient } from '@prisma/client';
import { AppError } from '../utils/AppError';
import { dateRangesOverlap } from '../utils/dates';

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface BedContext {
  id: string;
  bedLabel: string;
  status: string;
  room: {
    id: string;
    roomNumber: string;
    roomType: string;
    capacity: number;
    monthlyRate: number;
    genderPolicy: string;
    amenities: string;
    status: string;
    qrToken: string;
    floor: {
      id: string;
      floorNumber: number;
      label: string;
      building: {
        id: string;
        code: string;
        name: string;
        genderPolicy: string;
        distanceToWorksiteKm: number;
      };
    };
    beds: Array<{
      id: string;
      allocations: Array<{
        id: string;
        residentId: string;
        checkInDate: Date;
        checkOutDate: Date | null;
        status: string;
        resident: {
          id: string;
          gender: string;
          department: string;
          shiftTiming: string;
        };
      }>;
    }>;
  };
  allocations: Array<{
    id: string;
    residentId: string;
    checkInDate: Date;
    checkOutDate: Date | null;
    status: string;
  }>;
}

export interface PolicyCheckResult {
  eligible: boolean;
  reason?: string;
  code?: string;
  statusCode?: number;
}

/**
 * Single source of truth for bed allocation eligibility rules:
 * 1. Check-out cannot be before check-in.
 * 2. Neither the room nor the bed can be UNDER_MAINTENANCE.
 * 3. Building gender policy (MALE_ONLY / FEMALE_ONLY) must match resident gender.
 * 4. Room gender policy (MALE / FEMALE) must match resident gender.
 * 5. Shared rooms cannot mix genders on overlapping dates.
 * 6. A bed can never hold two residents on overlapping dates.
 */
export function evaluateBedEligibility(params: {
  bed: BedContext;
  residentGender: string;
  residentId?: string;
  checkInDate: Date;
  checkOutDate: Date | null;
  ignoreAllocationId?: string;
}): PolicyCheckResult {
  const { bed, residentGender, residentId, checkInDate, checkOutDate, ignoreAllocationId } = params;

  if (checkOutDate && checkOutDate < checkInDate) {
    return {
      eligible: false,
      reason: 'Check-out date cannot be earlier than check-in date.',
      code: 'INVALID_DATE_RANGE',
      statusCode: 400
    };
  }

  if (bed.room.status === 'UNDER_MAINTENANCE' || bed.status === 'UNDER_MAINTENANCE') {
    return {
      eligible: false,
      reason: `Room ${bed.room.roomNumber} / Bed ${bed.bedLabel} is under maintenance and cannot be allocated.`,
      code: 'UNDER_MAINTENANCE',
      statusCode: 409
    };
  }

  const buildingPolicy = bed.room.floor.building.genderPolicy;
  if (buildingPolicy === 'MALE_ONLY' && residentGender !== 'MALE') {
    return {
      eligible: false,
      reason: `Building ${bed.room.floor.building.name} is restricted to MALE residents only.`,
      code: 'GENDER_POLICY_VIOLATION',
      statusCode: 422
    };
  }
  if (buildingPolicy === 'FEMALE_ONLY' && residentGender !== 'FEMALE') {
    return {
      eligible: false,
      reason: `Building ${bed.room.floor.building.name} is restricted to FEMALE residents only.`,
      code: 'GENDER_POLICY_VIOLATION',
      statusCode: 422
    };
  }

  const roomPolicy = bed.room.genderPolicy;
  if ((roomPolicy === 'MALE' || roomPolicy === 'FEMALE') && roomPolicy !== residentGender) {
    return {
      eligible: false,
      reason: `Room ${bed.room.roomNumber} has gender policy ${roomPolicy}.`,
      code: 'GENDER_POLICY_VIOLATION',
      statusCode: 422
    };
  }

  // Enforce bed-level non-overlapping dates
  for (const alloc of bed.allocations) {
    if (alloc.id === ignoreAllocationId) continue;
    if (alloc.status !== 'ACTIVE' && alloc.status !== 'RESERVED') continue;
    if (dateRangesOverlap(checkInDate, checkOutDate, alloc.checkInDate, alloc.checkOutDate)) {
      return {
        eligible: false,
        reason: `Bed ${bed.bedLabel} in Room ${bed.room.roomNumber} is already booked during the requested dates.`,
        code: 'BED_DATE_CONFLICT',
        statusCode: 409
      };
    }
  }

  // Enforce same-gender co-occupancy inside shared rooms on overlapping dates
  for (const siblingBed of bed.room.beds) {
    for (const alloc of siblingBed.allocations) {
      if (alloc.id === ignoreAllocationId) continue;
      if (alloc.status !== 'ACTIVE' && alloc.status !== 'RESERVED') continue;
      if (residentId && alloc.residentId === residentId) continue;
      if (
        dateRangesOverlap(checkInDate, checkOutDate, alloc.checkInDate, alloc.checkOutDate) &&
        alloc.resident.gender !== residentGender
      ) {
        return {
          eligible: false,
          reason: `Room ${bed.room.roomNumber} currently houses a ${alloc.resident.gender} resident during these dates; mixed-gender room sharing is not permitted.`,
          code: 'ROOM_GENDER_CONFLICT',
          statusCode: 422
        };
      }
    }
  }

  return { eligible: true };
}

export async function loadBedWithContext(db: DbClient, bedId: string): Promise<BedContext> {
  const bed = await db.bed.findUnique({
    where: { id: bedId },
    include: {
      allocations: {
        where: { status: { in: ['ACTIVE', 'RESERVED'] } }
      },
      room: {
        include: {
          floor: {
            include: { building: true }
          },
          beds: {
            include: {
              allocations: {
                where: { status: { in: ['ACTIVE', 'RESERVED'] } },
                include: {
                  resident: {
                    select: {
                      id: true,
                      gender: true,
                      department: true,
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
  });

  if (!bed) {
    throw new AppError('Target bed not found', 404, 'BED_NOT_FOUND');
  }
  return bed;
}

/**
 * Recomputes a room's status from its beds whenever an allocation changes.
 * Rooms marked UNDER_MAINTENANCE remain UNDER_MAINTENANCE until cleared.
 */
export async function syncRoomAndBedStatuses(db: DbClient, roomId: string): Promise<void> {
  const room = await db.room.findUnique({
    where: { id: roomId },
    include: {
      beds: {
        include: {
          allocations: {
            where: { status: { in: ['ACTIVE', 'RESERVED'] } }
          }
        }
      }
    }
  });

  if (!room) return;

  for (const bed of room.beds) {
    if (bed.status === 'UNDER_MAINTENANCE') continue;
    const hasActive = bed.allocations.some((a) => a.status === 'ACTIVE');
    const hasReserved = bed.allocations.some((a) => a.status === 'RESERVED');
    const nextBedStatus = hasActive ? 'OCCUPIED' : hasReserved ? 'RESERVED' : 'AVAILABLE';
    if (bed.status !== nextBedStatus) {
      await db.bed.update({
        where: { id: bed.id },
        data: { status: nextBedStatus }
      });
    }
  }

  if (room.status === 'UNDER_MAINTENANCE') return;

  const updatedBeds = await db.bed.findMany({ where: { roomId } });
  const anyAvailable = updatedBeds.some((b) => b.status === 'AVAILABLE');
  const allOccupied = updatedBeds.length > 0 && updatedBeds.every((b) => b.status === 'OCCUPIED');
  const anyReserved = updatedBeds.some((b) => b.status === 'RESERVED');

  const nextRoomStatus = allOccupied
    ? 'OCCUPIED'
    : anyAvailable
    ? 'AVAILABLE'
    : anyReserved
    ? 'RESERVED'
    : 'AVAILABLE';

  if (room.status !== nextRoomStatus) {
    await db.room.update({
      where: { id: roomId },
      data: { status: nextRoomStatus }
    });
  }
}

export async function searchVacantBeds(
  db: DbClient,
  filters: {
    buildingId?: string;
    roomType?: string;
    gender?: string;
    amenity?: string;
    maxRate?: number;
    checkInDate?: Date;
    checkOutDate?: Date | null;
  }
) {
  const checkIn = filters.checkInDate ?? new Date();
  const checkOut = filters.checkOutDate ?? null;

  const beds = await db.bed.findMany({
    where: {
      status: { not: 'UNDER_MAINTENANCE' },
      room: {
        status: { not: 'UNDER_MAINTENANCE' },
        ...(filters.roomType ? { roomType: filters.roomType } : {}),
        ...(filters.maxRate !== undefined ? { monthlyRate: { lte: filters.maxRate } } : {}),
        floor: {
          ...(filters.buildingId ? { buildingId: filters.buildingId } : {})
        }
      }
    },
    include: {
      allocations: {
        where: { status: { in: ['ACTIVE', 'RESERVED'] } }
      },
      room: {
        include: {
          floor: { include: { building: true } },
          beds: {
            include: {
              allocations: {
                where: { status: { in: ['ACTIVE', 'RESERVED'] } },
                include: {
                  resident: {
                    select: { id: true, gender: true, department: true, shiftTiming: true }
                  }
                }
              }
            }
          }
        }
      }
    },
    orderBy: [
      { room: { floor: { building: { code: 'asc' } } } },
      { room: { roomNumber: 'asc' } },
      { bedLabel: 'asc' }
    ]
  });

  return beds.filter((bed) => {
    if (filters.amenity) {
      const amenities: string[] = JSON.parse(bed.room.amenities || '[]');
      const needle = filters.amenity.toLowerCase();
      if (!amenities.some((a) => a.toLowerCase().includes(needle))) {
        return false;
      }
    }

    if (filters.gender) {
      const check = evaluateBedEligibility({
        bed,
        residentGender: filters.gender,
        checkInDate: checkIn,
        checkOutDate: checkOut
      });
      return check.eligible;
    }

    // Without gender filter, still ensure bed isn't occupied on those dates
    return !bed.allocations.some((a) =>
      dateRangesOverlap(checkIn, checkOut, a.checkInDate, a.checkOutDate)
    );
  });
}
