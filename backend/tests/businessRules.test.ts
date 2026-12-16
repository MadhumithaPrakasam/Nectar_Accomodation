import { describe, expect, it } from 'vitest';
import { dateRangesOverlap } from '../src/utils/dates';
import { computeProratedAmount } from '../src/services/billing.service';
import { evaluateBedEligibility, BedContext } from '../src/services/property.service';
import { parseNlQueryDeterministic } from '../src/services/ai.service';

function makeBedFixture(overrides?: {
  bedStatus?: string;
  roomStatus?: string;
  roomGenderPolicy?: string;
  buildingGenderPolicy?: string;
  existingBedAllocations?: Array<{
    id: string;
    residentId: string;
    checkInDate: Date;
    checkOutDate: Date | null;
    status: string;
  }>;
  siblingAllocations?: Array<{
    id: string;
    residentId: string;
    checkInDate: Date;
    checkOutDate: Date | null;
    status: string;
    gender: string;
  }>;
}): BedContext {
  return {
    id: 'bed-1',
    bedLabel: 'B1',
    status: overrides?.bedStatus ?? 'AVAILABLE',
    allocations: overrides?.existingBedAllocations ?? [],
    room: {
      id: 'room-1',
      roomNumber: 'B-101',
      roomType: 'DOUBLE',
      capacity: 2,
      monthlyRate: 600,
      genderPolicy: overrides?.roomGenderPolicy ?? 'ANY',
      amenities: '["WiFi","AC"]',
      status: overrides?.roomStatus ?? 'AVAILABLE',
      qrToken: 'RM-TEST',
      floor: {
        id: 'floor-1',
        floorNumber: 1,
        label: 'Floor 1',
        building: {
          id: 'bld-1',
          code: 'BLD-B',
          name: 'Building B',
          genderPolicy: overrides?.buildingGenderPolicy ?? 'MIXED',
          distanceToWorksiteKm: 0.6
        }
      },
      beds: [
        {
          id: 'bed-1',
          allocations: []
        },
        {
          id: 'bed-2',
          allocations: (overrides?.siblingAllocations ?? []).map((s) => ({
            id: s.id,
            residentId: s.residentId,
            checkInDate: s.checkInDate,
            checkOutDate: s.checkOutDate,
            status: s.status,
            resident: {
              id: s.residentId,
              gender: s.gender,
              department: 'Engineering',
              shiftTiming: 'DAY'
            }
          }))
        }
      ]
    }
  };
}

describe('Date Overlap & Proration Business Rules', () => {
  it('detects overlapping date intervals including open-ended active stays', () => {
    const dec1 = new Date('2026-12-01T00:00:00Z');
    const dec15 = new Date('2026-12-15T00:00:00Z');
    const dec16 = new Date('2026-12-16T00:00:00Z');
    const dec31 = new Date('2026-12-31T00:00:00Z');

    expect(dateRangesOverlap(dec1, null, dec15, dec31)).toBe(true);
    expect(dateRangesOverlap(dec1, dec15, dec15, dec31)).toBe(true);
    expect(dateRangesOverlap(dec1, dec15, dec16, dec31)).toBe(false);
  });

  it('prorates partial-month charges accurately', () => {
    // 31-day month (Dec 2026): stay from Dec 17 to Dec 31 = 15 days inclusive
    const result = computeProratedAmount({
      monthlyRate: 620,
      checkInDate: new Date('2026-12-17T00:00:00Z'),
      checkOutDate: null,
      billingMonth: '2026-12'
    });
    expect(result.daysInMonth).toBe(31);
    expect(result.daysOccupied).toBe(15);
    expect(result.proratedRent).toBe(300);
  });

  it('charges full monthly rate when occupied all days of the month', () => {
    const result = computeProratedAmount({
      monthlyRate: 620,
      checkInDate: new Date('2026-11-01T00:00:00Z'),
      checkOutDate: null,
      billingMonth: '2026-12'
    });
    expect(result.daysOccupied).toBe(31);
    expect(result.proratedRent).toBe(620);
  });
});

describe('Bed Eligibility & Policy Enforcement', () => {
  it('rejects check-out earlier than check-in', () => {
    const res = evaluateBedEligibility({
      bed: makeBedFixture(),
      residentGender: 'MALE',
      checkInDate: new Date('2026-12-15T00:00:00Z'),
      checkOutDate: new Date('2026-12-10T00:00:00Z')
    });
    expect(res.eligible).toBe(false);
    expect(res.code).toBe('INVALID_DATE_RANGE');
  });

  it('rejects rooms or beds under maintenance', () => {
    const res = evaluateBedEligibility({
      bed: makeBedFixture({ roomStatus: 'UNDER_MAINTENANCE' }),
      residentGender: 'MALE',
      checkInDate: new Date('2026-12-10T00:00:00Z'),
      checkOutDate: null
    });
    expect(res.eligible).toBe(false);
    expect(res.code).toBe('UNDER_MAINTENANCE');
  });

  it('enforces building gender policy and shared-room same-gender rule', () => {
    const buildingBlocked = evaluateBedEligibility({
      bed: makeBedFixture({ buildingGenderPolicy: 'FEMALE_ONLY' }),
      residentGender: 'MALE',
      checkInDate: new Date('2026-12-10T00:00:00Z'),
      checkOutDate: null
    });
    expect(buildingBlocked.eligible).toBe(false);
    expect(buildingBlocked.code).toBe('GENDER_POLICY_VIOLATION');

    const sharedBlocked = evaluateBedEligibility({
      bed: makeBedFixture({
        buildingGenderPolicy: 'MIXED',
        roomGenderPolicy: 'ANY',
        siblingAllocations: [
          {
            id: 'alloc-sib',
            residentId: 'res-female',
            checkInDate: new Date('2026-12-01T00:00:00Z'),
            checkOutDate: null,
            status: 'ACTIVE',
            gender: 'FEMALE'
          }
        ]
      }),
      residentGender: 'MALE',
      residentId: 'res-male',
      checkInDate: new Date('2026-12-10T00:00:00Z'),
      checkOutDate: null
    });
    expect(sharedBlocked.eligible).toBe(false);
    expect(sharedBlocked.code).toBe('ROOM_GENDER_CONFLICT');
  });

  it('rejects double-booking a bed on overlapping dates', () => {
    const conflict = evaluateBedEligibility({
      bed: makeBedFixture({
        existingBedAllocations: [
          {
            id: 'alloc-1',
            residentId: 'res-1',
            checkInDate: new Date('2026-12-01T00:00:00Z'),
            checkOutDate: new Date('2026-12-20T00:00:00Z'),
            status: 'ACTIVE'
          }
        ]
      }),
      residentGender: 'MALE',
      residentId: 'res-2',
      checkInDate: new Date('2026-12-18T00:00:00Z'),
      checkOutDate: new Date('2026-12-30T00:00:00Z')
    });
    expect(conflict.eligible).toBe(false);
    expect(conflict.code).toBe('BED_DATE_CONFLICT');
  });
});

describe('Natural-Language Search Parser', () => {
  it('extracts building, team headcount, and grouping intent', () => {
    const parsed = parseNlQueryDeterministic(
      'free beds in Building B for 3 people from the same team'
    );
    expect(parsed.buildingHint).toBe('B');
    expect(parsed.minBedsNeeded).toBe(3);
    expect(parsed.sameTeamGroup).toBe(true);
  });
});
