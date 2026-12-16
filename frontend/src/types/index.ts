export type UserRole = 'ADMIN' | 'MANAGER' | 'RESIDENT';

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  residentId?: string | null;
}

export interface Bed {
  id: string;
  bedLabel: string;
  status: string;
  allocations?: Array<{
    id: string;
    status: string;
    checkInDate: string;
    checkOutDate: string | null;
    resident: {
      id: string;
      employeeId: string;
      fullName: string;
      department: string;
      gender: string;
      shiftTiming: string;
    };
  }>;
}

export interface Room {
  id: string;
  floorId: string;
  roomNumber: string;
  roomType: string;
  capacity: number;
  monthlyRate: number;
  genderPolicy: string;
  amenities: string[];
  status: string;
  qrToken: string;
  beds: Bed[];
}

export interface Floor {
  id: string;
  buildingId: string;
  floorNumber: number;
  label: string;
  rooms: Room[];
}

export interface Building {
  id: string;
  code: string;
  name: string;
  address: string;
  genderPolicy: string;
  distanceToWorksiteKm: number;
  amenities: string[];
  floors: Floor[];
  stats: {
    totalBeds: number;
    occupiedBeds: number;
    availableBeds: number;
    maintenanceBeds: number;
    occupancyPct: number;
  };
}

export interface Resident {
  id: string;
  employeeId: string;
  fullName: string;
  email: string;
  phone: string;
  department: string;
  nationality: string;
  gender: 'MALE' | 'FEMALE';
  shiftTiming: 'DAY' | 'NIGHT' | 'ROTATIONAL';
  worksite: string;
  contractStartDate: string;
  contractEndDate: string;
  visaExpiryDate: string | null;
  idExpiryDate: string | null;
  visaAlert?: 'EXPIRED' | 'EXPIRING_SOON' | 'VALID' | 'NONE';
  idAlert?: 'EXPIRED' | 'EXPIRING_SOON' | 'VALID' | 'NONE';
  activeAllocation?: Allocation | null;
}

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

export interface Allocation {
  id: string;
  residentId: string;
  bedId: string;
  checkInDate: string;
  checkOutDate: string | null;
  status: string;
  monthlyRent: number;
  handoverChecklist: HandoverChecklist;
  notes: string | null;
  resident?: Resident;
  bed?: Bed & {
    room: Room & {
      floor: Floor & {
        building: Building;
      };
    };
  };
}

export interface MaintenanceRequest {
  id: string;
  roomId: string;
  bedId: string | null;
  title: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  assignedTechnician: string | null;
  resolutionNotes: string | null;
  createdAt: string;
  resolvedAt: string | null;
  room?: {
    id: string;
    roomNumber: string;
    floor?: {
      label: string;
      building?: { code: string; name: string };
    };
  };
  bed?: { id: string; bedLabel: string } | null;
  resident?: { id: string; fullName: string; employeeId: string } | null;
}

export interface MonthlyCharge {
  id: string;
  residentId: string;
  allocationId: string;
  billingMonth: string;
  baseMonthlyRate: number;
  daysOccupied: number;
  daysInMonth: number;
  proratedRent: number;
  utilityCharge: number;
  deductionAmount: number;
  deductionReason: string | null;
  totalAmount: number;
  status: 'PENDING' | 'PAID' | 'DEDUCTED_FROM_PAYROLL';
  resident?: Resident;
  allocation?: Allocation;
}
