import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function addDays(base: Date, days: number): Date {
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
}

function formatYm(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

async function main() {
  console.log('Seeding HavenStaff Accommodation Management database...');

  // Clean existing records in dependency order so seed is repeatable
  await prisma.monthlyCharge.deleteMany();
  await prisma.maintenanceRequest.deleteMany();
  await prisma.allocation.deleteMany();
  await prisma.hiringPlan.deleteMany();
  await prisma.resident.deleteMany();
  await prisma.bed.deleteMany();
  await prisma.room.deleteMany();
  await prisma.floor.deleteMany();
  await prisma.building.deleteMany();
  await prisma.user.deleteMany();

  const [adminHash, managerHash, residentHash] = await Promise.all([
    bcrypt.hash('Admin123!', 10),
    bcrypt.hash('Manager123!', 10),
    bcrypt.hash('Resident123!', 10)
  ]);

  const adminUser = await prisma.user.create({
    data: {
      email: 'admin@nectar.local',
      passwordHash: adminHash,
      fullName: 'Elena Vance (Admin)',
      role: 'ADMIN'
    }
  });

  const managerUser = await prisma.user.create({
    data: {
      email: 'manager@nectar.local',
      passwordHash: managerHash,
      fullName: 'Marcus Chen (Manager)',
      role: 'MANAGER'
    }
  });

  const residentUser = await prisma.user.create({
    data: {
      email: 'resident@nectar.local',
      passwordHash: residentHash,
      fullName: 'Tariq Al-Mansoor',
      role: 'RESIDENT'
    }
  });

  // 1. Buildings, Floors, Rooms, Beds
  const bldA = await prisma.building.create({
    data: {
      code: 'BLD-A',
      name: 'Building A — North Residences',
      address: '140 Industrial Parkway North',
      genderPolicy: 'MALE_ONLY',
      distanceToWorksiteKm: 1.2,
      amenities: JSON.stringify(['WiFi', 'Gym', 'Laundry', 'Shuttle'])
    }
  });

  const bldB = await prisma.building.create({
    data: {
      code: 'BLD-B',
      name: 'Building B — Tech Hub Annex',
      address: '22 Innovation Boulevard',
      genderPolicy: 'MIXED',
      distanceToWorksiteKm: 0.6,
      amenities: JSON.stringify(['WiFi', 'AC', 'Co-working Lounge', 'Cafeteria'])
    }
  });

  const bldC = await prisma.building.create({
    data: {
      code: 'BLD-C',
      name: 'Building C — Garden Suites',
      address: '88 Crescent Gardens',
      genderPolicy: 'FEMALE_ONLY',
      distanceToWorksiteKm: 1.8,
      amenities: JSON.stringify(['WiFi', 'AC', 'Kitchenette', '24/7 Security'])
    }
  });

  // Floors
  const aF1 = await prisma.floor.create({ data: { buildingId: bldA.id, floorNumber: 1, label: 'Floor 1' } });
  const aF2 = await prisma.floor.create({ data: { buildingId: bldA.id, floorNumber: 2, label: 'Floor 2' } });
  const bF1 = await prisma.floor.create({ data: { buildingId: bldB.id, floorNumber: 1, label: 'Floor 1' } });
  const bF2 = await prisma.floor.create({ data: { buildingId: bldB.id, floorNumber: 2, label: 'Floor 2' } });
  const cF1 = await prisma.floor.create({ data: { buildingId: bldC.id, floorNumber: 1, label: 'Floor 1' } });

  async function makeRoom(params: {
    floorId: string;
    roomNumber: string;
    roomType: string;
    capacity: number;
    monthlyRate: number;
    genderPolicy: string;
    amenities: string[];
    status?: string;
    qrToken: string;
  }) {
    const status = params.status ?? 'AVAILABLE';
    const room = await prisma.room.create({
      data: {
        floorId: params.floorId,
        roomNumber: params.roomNumber,
        roomType: params.roomType,
        capacity: params.capacity,
        monthlyRate: params.monthlyRate,
        genderPolicy: params.genderPolicy,
        amenities: JSON.stringify(params.amenities),
        status,
        qrToken: params.qrToken
      }
    });
    const beds = [];
    for (let i = 1; i <= params.capacity; i++) {
      beds.push(
        await prisma.bed.create({
          data: {
            roomId: room.id,
            bedLabel: `B${i}`,
            status: status === 'UNDER_MAINTENANCE' ? 'UNDER_MAINTENANCE' : 'AVAILABLE'
          }
        })
      );
    }
    return { room, beds };
  }

  const a101 = await makeRoom({
    floorId: aF1.id,
    roomNumber: 'A-101',
    roomType: 'SINGLE',
    capacity: 1,
    monthlyRate: 850,
    genderPolicy: 'MALE',
    amenities: ['WiFi', 'AC', 'Attached Bath', 'Desk'],
    qrToken: 'RM-A101-QR'
  });

  const a102 = await makeRoom({
    floorId: aF1.id,
    roomNumber: 'A-102',
    roomType: 'DOUBLE',
    capacity: 2,
    monthlyRate: 550,
    genderPolicy: 'MALE',
    amenities: ['WiFi', 'AC', 'Wardrobe'],
    qrToken: 'RM-A102-QR'
  });

  const a201 = await makeRoom({
    floorId: aF2.id,
    roomNumber: 'A-201',
    roomType: 'SHARED_4',
    capacity: 4,
    monthlyRate: 400,
    genderPolicy: 'MALE',
    amenities: ['WiFi', 'Locker', 'Shared Bath'],
    qrToken: 'RM-A201-QR'
  });

  const b101 = await makeRoom({
    floorId: bF1.id,
    roomNumber: 'B-101',
    roomType: 'DOUBLE',
    capacity: 2,
    monthlyRate: 620,
    genderPolicy: 'MALE',
    amenities: ['WiFi', 'AC', 'Desk', 'Attached Bath'],
    qrToken: 'RM-B101-QR'
  });

  const b102 = await makeRoom({
    floorId: bF1.id,
    roomNumber: 'B-102',
    roomType: 'DOUBLE',
    capacity: 2,
    monthlyRate: 620,
    genderPolicy: 'FEMALE',
    amenities: ['WiFi', 'AC', 'Desk', 'Attached Bath'],
    qrToken: 'RM-B102-QR'
  });

  // 4-bed room on Building B Floor 2 — all vacant for team group NL search!
  const b201 = await makeRoom({
    floorId: bF2.id,
    roomNumber: 'B-201',
    roomType: 'SHARED_4',
    capacity: 4,
    monthlyRate: 450,
    genderPolicy: 'ANY',
    amenities: ['WiFi', 'AC', 'Locker'],
    qrToken: 'RM-B201-QR'
  });

  // Maintenance room for demonstrating edge case
  const b202 = await makeRoom({
    floorId: bF2.id,
    roomNumber: 'B-202',
    roomType: 'STUDIO',
    capacity: 1,
    monthlyRate: 950,
    genderPolicy: 'ANY',
    amenities: ['WiFi', 'AC', 'Kitchenette', 'Attached Bath'],
    status: 'UNDER_MAINTENANCE',
    qrToken: 'RM-B202-QR'
  });

  const c101 = await makeRoom({
    floorId: cF1.id,
    roomNumber: 'C-101',
    roomType: 'SINGLE',
    capacity: 1,
    monthlyRate: 880,
    genderPolicy: 'FEMALE',
    amenities: ['WiFi', 'AC', 'Kitchenette', 'Attached Bath'],
    qrToken: 'RM-C101-QR'
  });

  const c102 = await makeRoom({
    floorId: cF1.id,
    roomNumber: 'C-102',
    roomType: 'DOUBLE',
    capacity: 2,
    monthlyRate: 590,
    genderPolicy: 'FEMALE',
    amenities: ['WiFi', 'AC', 'Desk'],
    qrToken: 'RM-C102-QR'
  });

  const now = new Date();
  const currentMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const midMonthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 11));

  // 2. Residents
  const res1 = await prisma.resident.create({
    data: {
      userId: residentUser.id,
      employeeId: 'EMP-1001',
      fullName: 'Tariq Al-Mansoor',
      email: 'resident@nectar.local',
      phone: '+971501234501',
      department: 'Engineering',
      nationality: 'Jordan',
      gender: 'MALE',
      shiftTiming: 'DAY',
      worksite: 'HQ Campus',
      contractStartDate: addDays(now, -180),
      contractEndDate: addDays(now, 24), // Expiring soon for dashboard & forecast!
      visaExpiryDate: addDays(now, 18), // Document expiry alert!
      idExpiryDate: addDays(now, 210)
    }
  });

  const res2 = await prisma.resident.create({
    data: {
      employeeId: 'EMP-1002',
      fullName: 'Rohan Sharma',
      email: 'rohan.sharma@nectarcorp.com',
      phone: '+971501234502',
      department: 'Engineering',
      nationality: 'India',
      gender: 'MALE',
      shiftTiming: 'DAY',
      worksite: 'HQ Campus',
      contractStartDate: addDays(now, -90),
      contractEndDate: addDays(now, 275),
      visaExpiryDate: addDays(now, 190),
      idExpiryDate: addDays(now, 300)
    }
  });

  const res3 = await prisma.resident.create({
    data: {
      employeeId: 'EMP-1003',
      fullName: 'David Okafor',
      email: 'david.okafor@nectarcorp.com',
      phone: '+971501234503',
      department: 'Operations',
      nationality: 'Nigeria',
      gender: 'MALE',
      shiftTiming: 'NIGHT',
      worksite: 'Plant East',
      contractStartDate: addDays(now, -120),
      contractEndDate: addDays(now, 55),
      visaExpiryDate: addDays(now, -5), // Already expired alert!
      idExpiryDate: addDays(now, 140)
    }
  });

  const res4 = await prisma.resident.create({
    data: {
      employeeId: 'EMP-1004',
      fullName: 'Priya Nair',
      email: 'priya.nair@nectarcorp.com',
      phone: '+971501234504',
      department: 'Engineering',
      nationality: 'India',
      gender: 'FEMALE',
      shiftTiming: 'DAY',
      worksite: 'HQ Campus',
      contractStartDate: addDays(now, -60),
      contractEndDate: addDays(now, 310),
      visaExpiryDate: addDays(now, 45),
      idExpiryDate: addDays(now, 300)
    }
  });

  const res5 = await prisma.resident.create({
    data: {
      employeeId: 'EMP-1005',
      fullName: 'Mei Lin Tan',
      email: 'mei.tan@nectarcorp.com',
      phone: '+971501234505',
      department: 'Finance',
      nationality: 'Malaysia',
      gender: 'FEMALE',
      shiftTiming: 'DAY',
      worksite: 'HQ Campus',
      contractStartDate: addDays(now, -200),
      contractEndDate: addDays(now, 45),
      visaExpiryDate: addDays(now, 180),
      idExpiryDate: addDays(now, 22)
    }
  });

  // Unassigned residents ready for allocation / AI recommendation demo
  await prisma.resident.create({
    data: {
      employeeId: 'EMP-1006',
      fullName: 'Carlos Mendoza',
      email: 'carlos.mendoza@nectarcorp.com',
      phone: '+971501234506',
      department: 'Engineering',
      nationality: 'Philippines',
      gender: 'MALE',
      shiftTiming: 'DAY',
      worksite: 'HQ Campus',
      contractStartDate: now,
      contractEndDate: addDays(now, 365),
      visaExpiryDate: addDays(now, 340),
      idExpiryDate: addDays(now, 340)
    }
  });

  await prisma.resident.create({
    data: {
      employeeId: 'EMP-1007',
      fullName: 'Fatima Zahra',
      email: 'fatima.zahra@nectarcorp.com',
      phone: '+971501234507',
      department: 'Engineering',
      nationality: 'Morocco',
      gender: 'FEMALE',
      shiftTiming: 'DAY',
      worksite: 'HQ Campus',
      contractStartDate: now,
      contractEndDate: addDays(now, 365),
      visaExpiryDate: addDays(now, 350),
      idExpiryDate: addDays(now, 350)
    }
  });

  // 3. Allocations
  const alloc1 = await prisma.allocation.create({
    data: {
      residentId: res1.id,
      bedId: b101.beds[0].id,
      checkInDate: addDays(currentMonthStart, -30),
      checkOutDate: addDays(now, 24),
      status: 'ACTIVE',
      monthlyRent: b101.room.monthlyRate,
      handoverChecklist: JSON.stringify({
        keysIssued: true,
        keyCount: 2,
        mattress: true,
        desk: true,
        chair: true,
        wardrobe: true,
        conditionOnCheckIn: 'EXCELLENT'
      }),
      createdById: managerUser.id
    }
  });

  const alloc2 = await prisma.allocation.create({
    data: {
      residentId: res2.id,
      bedId: a102.beds[0].id,
      checkInDate: midMonthStart, // Mid-month check-in to demonstrate prorated rent!
      checkOutDate: null,
      status: 'ACTIVE',
      monthlyRent: a102.room.monthlyRate,
      handoverChecklist: JSON.stringify({
        keysIssued: true,
        keyCount: 1,
        mattress: true,
        desk: true,
        chair: true,
        wardrobe: true,
        conditionOnCheckIn: 'GOOD'
      }),
      createdById: managerUser.id
    }
  });

  const alloc3 = await prisma.allocation.create({
    data: {
      residentId: res3.id,
      bedId: a201.beds[0].id,
      checkInDate: addDays(currentMonthStart, -60),
      checkOutDate: null,
      status: 'ACTIVE',
      monthlyRent: a201.room.monthlyRate,
      handoverChecklist: JSON.stringify({
        keysIssued: true,
        keyCount: 1,
        mattress: true,
        desk: false,
        chair: true,
        wardrobe: true,
        conditionOnCheckIn: 'GOOD'
      }),
      createdById: adminUser.id
    }
  });

  const alloc4 = await prisma.allocation.create({
    data: {
      residentId: res4.id,
      bedId: b102.beds[0].id,
      checkInDate: addDays(currentMonthStart, -45),
      checkOutDate: null,
      status: 'ACTIVE',
      monthlyRent: b102.room.monthlyRate,
      handoverChecklist: JSON.stringify({
        keysIssued: true,
        keyCount: 2,
        mattress: true,
        desk: true,
        chair: true,
        wardrobe: true,
        conditionOnCheckIn: 'EXCELLENT'
      }),
      createdById: managerUser.id
    }
  });

  const alloc5 = await prisma.allocation.create({
    data: {
      residentId: res5.id,
      bedId: c101.beds[0].id,
      checkInDate: addDays(currentMonthStart, -90),
      checkOutDate: addDays(now, 15),
      status: 'ACTIVE',
      monthlyRent: c101.room.monthlyRate,
      handoverChecklist: JSON.stringify({
        keysIssued: true,
        keyCount: 2,
        mattress: true,
        desk: true,
        chair: true,
        wardrobe: true,
        conditionOnCheckIn: 'GOOD'
      }),
      createdById: managerUser.id
    }
  });

  // Update bed & room statuses to match seeded allocations
  const occupiedBedIds = [
    b101.beds[0].id,
    a102.beds[0].id,
    a201.beds[0].id,
    b102.beds[0].id,
    c101.beds[0].id
  ];
  await prisma.bed.updateMany({
    where: { id: { in: occupiedBedIds } },
    data: { status: 'OCCUPIED' }
  });
  await prisma.room.update({
    where: { id: c101.room.id },
    data: { status: 'OCCUPIED' }
  });

  // 4. Maintenance Requests
  await prisma.maintenanceRequest.createMany({
    data: [
      {
        roomId: b101.room.id,
        bedId: b101.beds[0].id,
        residentId: res1.id,
        reportedByUserId: residentUser.id,
        title: 'AC thermostat not cooling below 24C',
        description: 'Air conditioning unit runs continuously but room remains warm during afternoon.',
        category: 'HVAC',
        priority: 'HIGH',
        status: 'ASSIGNED',
        assignedTechnician: 'Samir K. (HVAC Tech)'
      },
      {
        roomId: b202.room.id,
        reportedByUserId: managerUser.id,
        title: 'Bathroom pipe leak & tile resealing',
        description: 'Water seepage detected near shower drain; room placed under maintenance until repaired.',
        category: 'PLUMBING',
        priority: 'URGENT',
        status: 'IN_PROGRESS',
        assignedTechnician: 'Raju P. (Plumbing)'
      },
      {
        roomId: a102.room.id,
        residentId: res2.id,
        reportedByUserId: managerUser.id,
        title: 'Study desk lamp flickering',
        description: 'Desk socket loose or bulb ballast needs replacement.',
        category: 'ELECTRICAL',
        priority: 'LOW',
        status: 'OPEN'
      },
      {
        roomId: c101.room.id,
        residentId: res5.id,
        reportedByUserId: managerUser.id,
        title: 'Kitchenette exhaust fan cleaned',
        description: 'Filter replaced and fan tested.',
        category: 'CLEANING',
        priority: 'MEDIUM',
        status: 'RESOLVED',
        assignedTechnician: 'Facilities Team B',
        resolutionNotes: 'Replaced carbon filter and verified airflow.',
        resolvedAt: addDays(now, -2)
      }
    ]
  });

  // 5. Monthly Charges for current month
  const currentYm = formatYm(now);
  const daysInCurrMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0)).getUTCDate();
  const midDays = daysInCurrMonth - 10;
  const proratedAlloc2 = Math.round(((alloc2.monthlyRent * midDays) / daysInCurrMonth) * 100) / 100;

  await prisma.monthlyCharge.createMany({
    data: [
      {
        residentId: res1.id,
        allocationId: alloc1.id,
        billingMonth: currentYm,
        baseMonthlyRate: alloc1.monthlyRent,
        daysOccupied: daysInCurrMonth,
        daysInMonth: daysInCurrMonth,
        proratedRent: alloc1.monthlyRent,
        utilityCharge: 40,
        deductionAmount: 0,
        totalAmount: alloc1.monthlyRent + 40,
        status: 'DEDUCTED_FROM_PAYROLL'
      },
      {
        residentId: res2.id,
        allocationId: alloc2.id,
        billingMonth: currentYm,
        baseMonthlyRate: alloc2.monthlyRent,
        daysOccupied: midDays,
        daysInMonth: daysInCurrMonth,
        proratedRent: proratedAlloc2,
        utilityCharge: 25,
        deductionAmount: 0,
        totalAmount: Math.round((proratedAlloc2 + 25) * 100) / 100,
        status: 'PENDING'
      },
      {
        residentId: res3.id,
        allocationId: alloc3.id,
        billingMonth: currentYm,
        baseMonthlyRate: alloc3.monthlyRent,
        daysOccupied: daysInCurrMonth,
        daysInMonth: daysInCurrMonth,
        proratedRent: alloc3.monthlyRent,
        utilityCharge: 30,
        deductionAmount: 25,
        deductionReason: 'Replacement access keycard fee',
        totalAmount: alloc3.monthlyRent + 55,
        status: 'PENDING'
      },
      {
        residentId: res4.id,
        allocationId: alloc4.id,
        billingMonth: currentYm,
        baseMonthlyRate: alloc4.monthlyRent,
        daysOccupied: daysInCurrMonth,
        daysInMonth: daysInCurrMonth,
        proratedRent: alloc4.monthlyRent,
        utilityCharge: 40,
        deductionAmount: 0,
        totalAmount: alloc4.monthlyRent + 40,
        status: 'PAID'
      },
      {
        residentId: res5.id,
        allocationId: alloc5.id,
        billingMonth: currentYm,
        baseMonthlyRate: alloc5.monthlyRent,
        daysOccupied: daysInCurrMonth,
        daysInMonth: daysInCurrMonth,
        proratedRent: alloc5.monthlyRent,
        utilityCharge: 45,
        deductionAmount: 0,
        totalAmount: alloc5.monthlyRent + 45,
        status: 'PAID'
      }
    ]
  });

  // 6. Hiring Plans for next 3 months
  const m1 = formatYm(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)));
  const m2 = formatYm(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 2, 1)));
  const m3 = formatYm(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 3, 1)));

  await prisma.hiringPlan.createMany({
    data: [
      {
        department: 'Engineering',
        targetMonth: m1,
        expectedHeadcount: 4,
        notes: 'Q1 graduate software engineer cohort'
      },
      {
        department: 'Operations',
        targetMonth: m2,
        expectedHeadcount: 6,
        notes: 'Plant East night-shift expansion'
      },
      {
        department: 'Logistics',
        targetMonth: m3,
        expectedHeadcount: 5,
        notes: 'Seasonal fleet & warehouse onboarding'
      }
    ]
  });

  console.log('Seed completed successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
