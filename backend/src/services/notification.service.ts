import { prisma } from '../config/prisma';

export type NotificationType =
  | 'ALLOCATION_CONFIRMED'
  | 'ROOM_TRANSFERRED'
  | 'CHECKED_OUT';

export async function sendResidentEmailNotification(params: {
  residentId: string;
  recipientEmail: string;
  recipientName: string;
  type: NotificationType;
  buildingCode: string;
  buildingName: string;
  roomNumber: string;
  bedLabel: string;
  effectiveDate: Date;
  monthlyRent?: number;
}) {
  const dateStr = params.effectiveDate.toISOString().slice(0, 10);

  let subject = '';
  let body = '';

  if (params.type === 'ALLOCATION_CONFIRMED') {
    subject = `Your accommodation slot has been booked — ${params.buildingCode} Room ${params.roomNumber} (Bed ${params.bedLabel})`;
    body = [
      `Hello ${params.recipientName},`,
      '',
      'Your accommodation slot has been booked!',
      `• Building: ${params.buildingName} (${params.buildingCode})`,
      `• Room & Bed: Room ${params.roomNumber}, Bed ${params.bedLabel}`,
      `• Check-In Date: ${dateStr}`,
      ...(params.monthlyRent !== undefined
        ? [`• Monthly Rate: $${params.monthlyRent}/month`]
        : []),
      '',
      'Please check your Dashboard in HavenStaff to review your handover inventory checklist and room QR code.'
    ].join('\n');
  } else if (params.type === 'ROOM_TRANSFERRED') {
    subject = `Room transfer confirmed — ${params.buildingCode} Room ${params.roomNumber} (Bed ${params.bedLabel})`;
    body = [
      `Hello ${params.recipientName},`,
      '',
      'Your accommodation has been transferred to a new slot!',
      `• New Building: ${params.buildingName} (${params.buildingCode})`,
      `• New Room & Bed: Room ${params.roomNumber}, Bed ${params.bedLabel}`,
      `• Transfer Effective Date: ${dateStr}`,
      ...(params.monthlyRent !== undefined
        ? [`• Updated Monthly Rate: $${params.monthlyRent}/month`]
        : []),
      '',
      'Please sign in to HavenStaff to view your updated room details.'
    ].join('\n');
  } else {
    subject = `Check-out completed — ${params.buildingCode} Room ${params.roomNumber} (Bed ${params.bedLabel})`;
    body = [
      `Hello ${params.recipientName},`,
      '',
      `Your check-out from ${params.buildingName} (${params.buildingCode}), Room ${params.roomNumber}, Bed ${params.bedLabel} has been recorded for ${dateStr}.`,
      '',
      'Your final prorated monthly statement will appear in your Monthly Billing tab.'
    ].join('\n');
  }

  return prisma.notification.create({
    data: {
      residentId: params.residentId,
      recipientEmail: params.recipientEmail,
      subject,
      body,
      type: params.type,
      deliveryStatus: 'IN_APP_DELIVERED'
    }
  });
}
