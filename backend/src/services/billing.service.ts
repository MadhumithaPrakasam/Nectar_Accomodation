import { prisma } from '../config/prisma';
import { AppError } from '../utils/AppError';
import {
  calculateOccupiedDaysInMonth,
  formatYearMonth,
  getMonthBounds,
  roundCurrency
} from '../utils/dates';

export function computeProratedAmount(params: {
  monthlyRate: number;
  checkInDate: Date;
  checkOutDate: Date | null;
  billingMonth: string;
}) {
  const { daysOccupied, daysInMonth } = calculateOccupiedDaysInMonth(
    params.checkInDate,
    params.checkOutDate,
    params.billingMonth
  );
  const proratedRent =
    daysOccupied === 0
      ? 0
      : daysOccupied === daysInMonth
      ? roundCurrency(params.monthlyRate)
      : roundCurrency((params.monthlyRate * daysOccupied) / daysInMonth);

  return {
    daysOccupied,
    daysInMonth,
    proratedRent
  };
}

const statementInclude = {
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
} as const;

export async function upsertChargeForAllocation(
  alloc: {
    id: string;
    residentId: string;
    monthlyRent: number;
    checkInDate: Date;
    checkOutDate: Date | null;
    status: string;
  },
  billingMonth: string,
  defaultUtilityCharge = 0
) {
  if (alloc.status === 'RESERVED') return null;

  const { daysOccupied, daysInMonth, proratedRent } = computeProratedAmount({
    monthlyRate: alloc.monthlyRent,
    checkInDate: alloc.checkInDate,
    checkOutDate: alloc.checkOutDate,
    billingMonth
  });

  if (daysOccupied <= 0) return null;

  const proratedUtility =
    defaultUtilityCharge > 0
      ? roundCurrency((defaultUtilityCharge * daysOccupied) / daysInMonth)
      : 0;

  const existing = await prisma.monthlyCharge.findUnique({
    where: {
      allocationId_billingMonth: {
        allocationId: alloc.id,
        billingMonth
      }
    }
  });

  if (existing) {
    const utilityCharge = existing.utilityCharge || proratedUtility;
    const totalAmount = roundCurrency(
      proratedRent + utilityCharge + existing.deductionAmount
    );
    return prisma.monthlyCharge.update({
      where: { id: existing.id },
      data:
        existing.status === 'PENDING'
          ? {
              baseMonthlyRate: alloc.monthlyRent,
              daysOccupied,
              daysInMonth,
              proratedRent,
              utilityCharge,
              totalAmount
            }
          : {},
      include: statementInclude
    });
  }

  const totalAmount = roundCurrency(proratedRent + proratedUtility);
  return prisma.monthlyCharge.create({
    data: {
      residentId: alloc.residentId,
      allocationId: alloc.id,
      billingMonth,
      baseMonthlyRate: alloc.monthlyRent,
      daysOccupied,
      daysInMonth,
      proratedRent,
      utilityCharge: proratedUtility,
      deductionAmount: 0,
      totalAmount,
      status: 'PENDING'
    },
    include: statementInclude
  });
}

export async function syncAllocationBilling(alloc: {
  id: string;
  residentId: string;
  monthlyRent: number;
  checkInDate: Date;
  checkOutDate: Date | null;
  status: string;
}) {
  const months = new Set<string>([formatYearMonth(alloc.checkInDate)]);
  if (alloc.checkOutDate) {
    months.add(formatYearMonth(alloc.checkOutDate));
  } else {
    const nowYm = formatYearMonth(new Date());
    if (nowYm >= formatYearMonth(alloc.checkInDate)) {
      months.add(nowYm);
    }
  }

  for (const ym of months) {
    await upsertChargeForAllocation(alloc, ym, 0);
  }
}

export async function generateMonthlyStatements(
  billingMonth: string,
  defaultUtilityCharge = 0
) {
  const { start, end } = getMonthBounds(billingMonth);

  // Find allocations whose stay overlaps [start, end]
  const allocations = await prisma.allocation.findMany({
    where: {
      status: { in: ['ACTIVE', 'CHECKED_OUT', 'TRANSFERRED'] },
      checkInDate: { lte: end },
      OR: [{ checkOutDate: null }, { checkOutDate: { gte: start } }]
    }
  });

  const results = [];
  for (const alloc of allocations) {
    const statement = await upsertChargeForAllocation(
      alloc,
      billingMonth,
      defaultUtilityCharge
    );
    if (statement) results.push(statement);
  }

  return results;
}

export async function updateMonthlyCharge(
  chargeId: string,
  input: {
    utilityCharge?: number;
    deductionAmount?: number;
    deductionReason?: string;
    status?: 'PENDING' | 'PAID' | 'DEDUCTED_FROM_PAYROLL';
  }
) {
  const existing = await prisma.monthlyCharge.findUnique({ where: { id: chargeId } });
  if (!existing) {
    throw new AppError('Monthly charge statement not found', 404, 'CHARGE_NOT_FOUND');
  }

  const utilityCharge =
    input.utilityCharge !== undefined ? roundCurrency(input.utilityCharge) : existing.utilityCharge;
  const deductionAmount =
    input.deductionAmount !== undefined
      ? roundCurrency(input.deductionAmount)
      : existing.deductionAmount;
  const totalAmount = roundCurrency(
    existing.proratedRent + utilityCharge + deductionAmount
  );

  return prisma.monthlyCharge.update({
    where: { id: chargeId },
    data: {
      utilityCharge,
      deductionAmount,
      deductionReason:
        input.deductionReason !== undefined ? input.deductionReason : existing.deductionReason,
      status: input.status ?? existing.status,
      totalAmount
    },
    include: {
      resident: true,
      allocation: {
        include: {
          bed: {
            include: { room: { include: { floor: { include: { building: true } } } } }
          }
        }
      }
    }
  });
}
