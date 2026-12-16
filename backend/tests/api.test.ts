import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const testDbPath = path.resolve(__dirname, '../prisma/test-integration.db');
process.env.DATABASE_URL = `file:${testDbPath.replace(/\\/g, '/')}`;
process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'integration-test-secret';
process.env.GEMINI_API_KEY = '';
process.env.OPENAI_API_KEY = '';

import { createApp } from '../src/app';
import { prisma } from '../src/config/prisma';

const app = createApp();

let managerToken = '';
let residentToken = '';
let maleBuildingId = '';
let maleBed1Id = '';
let maleBed2Id = '';
let femaleOnlyBedId = '';
let maintenanceBedId = '';
let maleResident1Id = '';
let maleResident2Id = '';

beforeAll(async () => {
  if (fs.existsSync(testDbPath)) {
    fs.unlinkSync(testDbPath);
  }

  execSync('npx prisma migrate deploy', {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: process.env.DATABASE_URL },
    stdio: 'pipe'
  });

  // Seed minimal isolated test dataset via Prisma
  const bcrypt = await import('bcryptjs');
  const managerHash = await bcrypt.hash('Manager123!', 10);
  const residentHash = await bcrypt.hash('Resident123!', 10);

  await prisma.user.create({
    data: {
      email: 'manager@test.local',
      passwordHash: managerHash,
      fullName: 'Test Manager',
      role: 'MANAGER'
    }
  });

  const residentUser = await prisma.user.create({
    data: {
      email: 'resident@test.local',
      passwordHash: residentHash,
      fullName: 'Test Resident',
      role: 'RESIDENT'
    }
  });

  const bldMale = await prisma.building.create({
    data: {
      code: 'BLD-A',
      name: 'Building A',
      address: 'North Campus',
      genderPolicy: 'MALE_ONLY',
      distanceToWorksiteKm: 1.0
    }
  });
  maleBuildingId = bldMale.id;

  const bldFemale = await prisma.building.create({
    data: {
      code: 'BLD-C',
      name: 'Building C',
      address: 'South Campus',
      genderPolicy: 'FEMALE_ONLY',
      distanceToWorksiteKm: 1.5
    }
  });

  const f1 = await prisma.floor.create({
    data: { buildingId: bldMale.id, floorNumber: 1, label: 'Floor 1' }
  });
  const f2 = await prisma.floor.create({
    data: { buildingId: bldFemale.id, floorNumber: 1, label: 'Floor 1' }
  });

  const roomAvail = await prisma.room.create({
    data: {
      floorId: f1.id,
      roomNumber: 'A-101',
      roomType: 'DOUBLE',
      capacity: 2,
      monthlyRate: 620,
      genderPolicy: 'MALE',
      amenities: '["WiFi","AC"]',
      status: 'AVAILABLE',
      qrToken: 'QR-A101'
    }
  });

  const roomMaint = await prisma.room.create({
    data: {
      floorId: f1.id,
      roomNumber: 'A-102',
      roomType: 'SINGLE',
      capacity: 1,
      monthlyRate: 800,
      genderPolicy: 'MALE',
      status: 'UNDER_MAINTENANCE',
      qrToken: 'QR-A102'
    }
  });

  const roomFemale = await prisma.room.create({
    data: {
      floorId: f2.id,
      roomNumber: 'C-101',
      roomType: 'SINGLE',
      capacity: 1,
      monthlyRate: 700,
      genderPolicy: 'FEMALE',
      status: 'AVAILABLE',
      qrToken: 'QR-C101'
    }
  });

  const b1 = await prisma.bed.create({
    data: { roomId: roomAvail.id, bedLabel: 'B1', status: 'AVAILABLE' }
  });
  const b2 = await prisma.bed.create({
    data: { roomId: roomAvail.id, bedLabel: 'B2', status: 'AVAILABLE' }
  });
  const bMaint = await prisma.bed.create({
    data: { roomId: roomMaint.id, bedLabel: 'B1', status: 'UNDER_MAINTENANCE' }
  });
  const bFemale = await prisma.bed.create({
    data: { roomId: roomFemale.id, bedLabel: 'B1', status: 'AVAILABLE' }
  });

  maleBed1Id = b1.id;
  maleBed2Id = b2.id;
  maintenanceBedId = bMaint.id;
  femaleOnlyBedId = bFemale.id;

  const r1 = await prisma.resident.create({
    data: {
      userId: residentUser.id,
      employeeId: 'EMP-T1',
      fullName: 'Resident One',
      email: 'resident@test.local',
      phone: '+97150000001',
      department: 'Engineering',
      nationality: 'India',
      gender: 'MALE',
      shiftTiming: 'DAY',
      worksite: 'HQ',
      contractStartDate: new Date('2026-01-01T00:00:00Z'),
      contractEndDate: new Date('2027-02-28T00:00:00Z')
    }
  });

  const r2 = await prisma.resident.create({
    data: {
      employeeId: 'EMP-T2',
      fullName: 'Resident Two',
      email: 'resident2@test.local',
      phone: '+97150000002',
      department: 'Engineering',
      nationality: 'Egypt',
      gender: 'MALE',
      shiftTiming: 'DAY',
      worksite: 'HQ',
      contractStartDate: new Date('2026-01-01T00:00:00Z'),
      contractEndDate: new Date('2027-06-30T00:00:00Z')
    }
  });

  maleResident1Id = r1.id;
  maleResident2Id = r2.id;

  const mgrLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'manager@test.local', password: 'Manager123!' });
  managerToken = mgrLogin.body.token;

  const resLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'resident@test.local', password: 'Resident123!' });
  residentToken = resLogin.body.token;
});

afterAll(async () => {
  await prisma.$disconnect();
  if (fs.existsSync(testDbPath)) {
    fs.unlinkSync(testDbPath);
  }
});

describe('API Integration Tests & Server-Side Edge Cases', () => {
  it('enforces RBAC: residents cannot create allocations', async () => {
    const res = await request(app)
      .post('/api/allocations')
      .set('Authorization', `Bearer ${residentToken}`)
      .send({
        residentId: maleResident1Id,
        bedId: maleBed1Id,
        checkInDate: '2026-12-16'
      });
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects check-out date earlier than check-in date (400)', async () => {
    const res = await request(app)
      .post('/api/allocations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        residentId: maleResident1Id,
        bedId: maleBed1Id,
        checkInDate: '2026-12-20',
        checkOutDate: '2026-12-10'
      });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_DATE_RANGE');
  });

  it('rejects allocating a bed under maintenance (409)', async () => {
    const res = await request(app)
      .post('/api/allocations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        residentId: maleResident1Id,
        bedId: maintenanceBedId,
        checkInDate: '2026-12-16'
      });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('UNDER_MAINTENANCE');
  });

  it('enforces building gender policy on allocation (422)', async () => {
    const res = await request(app)
      .post('/api/allocations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        residentId: maleResident1Id,
        bedId: femaleOnlyBedId,
        checkInDate: '2026-12-16'
      });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('GENDER_POLICY_VIOLATION');
  });

  it('allocates bed, prevents double-booking (409), generates prorated billing, and transfers cleanly', async () => {
    // 1. Allocate resident 1 starting Dec 17 (15 days of Dec 2026 -> prorated $300 of $620)
    const allocRes = await request(app)
      .post('/api/allocations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        residentId: maleResident1Id,
        bedId: maleBed1Id,
        checkInDate: '2026-12-17'
      });
    expect(allocRes.status).toBe(201);
    const allocationId = allocRes.body.allocation.id;

    // 2. Attempt double-booking same bed on overlapping dates -> 409
    const doubleBook = await request(app)
      .post('/api/allocations')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        residentId: maleResident2Id,
        bedId: maleBed1Id,
        checkInDate: '2026-12-20'
      });
    expect(doubleBook.status).toBe(409);
    expect(doubleBook.body.error.code).toBe('BED_DATE_CONFLICT');

    // 3. Generate prorated monthly statement for 2026-12
    const billingRes = await request(app)
      .post('/api/billing/generate')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ billingMonth: '2026-12', defaultUtilityCharge: 0 });
    expect(billingRes.status).toBe(201);
    expect(billingRes.body.statements[0].daysOccupied).toBe(15);
    expect(billingRes.body.statements[0].proratedRent).toBe(300);

    // 4. Transfer resident 1 to bed 2 on Dec 22
    const transferRes = await request(app)
      .post(`/api/allocations/${allocationId}/transfer`)
      .set('Authorization', `Bearer ${managerToken}`)
      .send({
        targetBedId: maleBed2Id,
        transferDate: '2026-12-22',
        notes: 'Closer to window'
      });
    expect(transferRes.status).toBe(200);
    expect(transferRes.body.allocation.bedId).toBe(maleBed2Id);

    // 5. Verify resident received booking & transfer email notifications
    const notifRes = await request(app)
      .get('/api/notifications')
      .set('Authorization', `Bearer ${residentToken}`);
    expect(notifRes.status).toBe(200);
    expect(notifRes.body.unreadCount).toBe(2);
    expect(notifRes.body.notifications.some((n: { subject: string }) =>
      n.subject.includes('Your accommodation slot has been booked')
    )).toBe(true);
  });

  it('serves vacant bed search and AI endpoints in fallback mode without paid keys', async () => {
    const searchRes = await request(app)
      .get(`/api/properties/beds/search?buildingId=${maleBuildingId}&gender=MALE`)
      .set('Authorization', `Bearer ${managerToken}`);
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.count).toBeGreaterThanOrEqual(1);

    const aiRec = await request(app)
      .post('/api/ai/recommend-bed')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ residentId: maleResident2Id });
    expect(aiRec.status).toBe(200);
    expect(aiRec.body.mode).toBe('fallback');
    expect(aiRec.body.recommendations.length).toBeGreaterThanOrEqual(1);

    const aiNl = await request(app)
      .post('/api/ai/nl-search')
      .set('Authorization', `Bearer ${managerToken}`)
      .send({ query: 'free beds in Building A for 1 person' });
    expect(aiNl.status).toBe(200);
    expect(aiNl.body.parsedIntent.buildingHint).toBe('A');

    const aiForecast = await request(app)
      .get('/api/ai/forecast')
      .set('Authorization', `Bearer ${managerToken}`);
    expect(aiForecast.status).toBe(200);
    expect(aiForecast.body.projections).toHaveLength(3);
  });
});
