/**
 * Date helpers using UTC calendar day boundaries so proration and overlap
 * calculations remain deterministic across timezones.
 */

export function toUtcDayStart(dateInput: Date | string): Date {
  const d = typeof dateInput === 'string' ? new Date(dateInput) : new Date(dateInput.getTime());
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
}

export function getDaysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function getMonthBounds(billingMonth: string): { start: Date; end: Date; daysInMonth: number } {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(billingMonth);
  if (!match) {
    throw new Error(`Invalid billingMonth format "${billingMonth}". Expected YYYY-MM.`);
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const daysInMonth = getDaysInMonth(year, month);
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, month - 1, daysInMonth, 23, 59, 59, 999));
  return { start, end, daysInMonth };
}

/**
 * Checks whether two date intervals [startA, endA] and [startB, endB] overlap.
 * A null endDate represents an open-ended (indefinite) allocation.
 */
export function dateRangesOverlap(
  startA: Date,
  endA: Date | null,
  startB: Date,
  endB: Date | null
): boolean {
  const sA = toUtcDayStart(startA).getTime();
  const sB = toUtcDayStart(startB).getTime();
  const eA = endA ? toUtcDayStart(endA).getTime() : Number.POSITIVE_INFINITY;
  const eB = endB ? toUtcDayStart(endB).getTime() : Number.POSITIVE_INFINITY;
  return sA <= eB && sB <= eA;
}

/**
 * Computes inclusive calendar days an allocation overlaps a given YYYY-MM month.
 */
export function calculateOccupiedDaysInMonth(
  checkInDate: Date,
  checkOutDate: Date | null,
  billingMonth: string
): { daysOccupied: number; daysInMonth: number } {
  const { start: monthStart, end: monthEnd, daysInMonth } = getMonthBounds(billingMonth);
  const allocStart = toUtcDayStart(checkInDate);
  const allocEnd = checkOutDate ? toUtcDayStart(checkOutDate) : toUtcDayStart(monthEnd);
  const monthStartDay = toUtcDayStart(monthStart);
  const monthEndDay = toUtcDayStart(monthEnd);

  const overlapStart = allocStart > monthStartDay ? allocStart : monthStartDay;
  const overlapEnd = allocEnd < monthEndDay ? allocEnd : monthEndDay;

  if (overlapEnd < overlapStart) {
    return { daysOccupied: 0, daysInMonth };
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const daysOccupied = Math.round((overlapEnd.getTime() - overlapStart.getTime()) / msPerDay) + 1;
  return { daysOccupied, daysInMonth };
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function formatYearMonth(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}
