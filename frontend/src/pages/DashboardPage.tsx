import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BedDouble,
  Building2,
  CalendarClock,
  CheckCircle2,
  Receipt,
  Sparkles,
  Wrench
} from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';

interface ManagerDashboardData {
  role: string;
  summary: {
    totalBeds: number;
    occupiedBeds: number;
    vacantBeds: number;
    maintenanceBeds: number;
    overallOccupancyPct: number;
    openMaintenanceCount: number;
    upcomingCheckoutsCount: number;
    documentExpiryAlertsCount: number;
    pendingBillingCount: number;
    pendingBillingAmount: number;
  };
  buildingStats: Array<{
    id: string;
    code: string;
    name: string;
    genderPolicy: string;
    totalBeds: number;
    occupiedBeds: number;
    vacantBeds: number;
    maintenanceBeds: number;
    occupancyPct: number;
  }>;
  upcomingCheckouts: Array<{
    residentId: string;
    fullName: string;
    employeeId: string;
    department: string;
    buildingCode: string;
    roomNumber: string;
    bedLabel: string;
    expectedDate: string;
    source: string;
  }>;
  openMaintenance: Array<{
    id: string;
    title: string;
    priority: string;
    status: string;
    category: string;
    assignedTechnician: string | null;
    room: {
      roomNumber: string;
      floor: { building: { code: string } };
    };
  }>;
}

interface ResidentDashboardData {
  role: 'RESIDENT';
  resident: {
    id: string;
    employeeId: string;
    fullName: string;
    department: string;
    worksite: string;
    contractEndDate: string;
    visaExpiryDate: string | null;
    idExpiryDate: string | null;
    allocations: Array<{
      id: string;
      checkInDate: string;
      checkOutDate: string | null;
      monthlyRent: number;
      handoverChecklist: Record<string, unknown>;
      bed: {
        bedLabel: string;
        room: {
          roomNumber: string;
          roomType: string;
          qrToken: string;
          floor: { label: string; building: { name: string; code: string; address: string } };
        };
      };
    }>;
    monthlyCharges: Array<{
      id: string;
      billingMonth: string;
      totalAmount: number;
      status: string;
    }>;
    maintenanceRequests: Array<{
      id: string;
      title: string;
      status: string;
      priority: string;
      createdAt: string;
    }>;
  } | null;
}

export const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  const [data, setData] = useState<ManagerDashboardData | ResidentDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function load() {
      try {
        const res = await apiClient.get('/dashboard');
        setData(res.data);
      } catch (err) {
        setError(getApiErrorMessage(err, 'Failed to load dashboard'));
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-8 w-56 bg-slate-200 rounded" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-slate-200 rounded-xl" />
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
        {error}
      </div>
    );
  }

  if (!data) return null;

  if (data.role === 'RESIDENT') {
    const resData = data as ResidentDashboardData;
    const resident = resData.resident;
    const activeAlloc = resident?.allocations?.[0];

    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Welcome, {user?.fullName}</h1>
          <p className="text-sm text-slate-500">
            Your staff accommodation summary, inventory handover, and support tickets.
          </p>
        </div>

        {!resident ? (
          <EmptyState
            title="No Employee Profile Linked Yet"
            description="Your account is registered, but HR or your Accommodation Manager hasn't linked an employee profile to your email yet."
          />
        ) : (
          <>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
                <div className="flex items-center justify-between mb-4">
                  <h2 className="font-semibold text-slate-900 flex items-center gap-2">
                    <BedDouble className="w-5 h-5 text-brand-600" /> Current Accommodation
                  </h2>
                  {activeAlloc && <StatusBadge value="ACTIVE" />}
                </div>
                {activeAlloc ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 bg-slate-50 p-4 rounded-lg">
                      <div>
                        <div className="text-xs text-slate-500">Building</div>
                        <div className="font-semibold text-slate-900">
                          {activeAlloc.bed.room.floor.building.code}
                        </div>
                        <div className="text-xs text-slate-500">
                          {activeAlloc.bed.room.floor.building.name}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Room & Bed</div>
                        <div className="font-semibold text-slate-900">
                          {activeAlloc.bed.room.roomNumber} · {activeAlloc.bed.bedLabel}
                        </div>
                        <div className="text-xs text-slate-500">
                          {activeAlloc.bed.room.roomType}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Check-In</div>
                        <div className="font-semibold text-slate-900">
                          {new Date(activeAlloc.checkInDate).toLocaleDateString()}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">Monthly Rate</div>
                        <div className="font-semibold text-slate-900">${activeAlloc.monthlyRent}</div>
                      </div>
                    </div>

                    <div>
                      <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                        Handover Inventory
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {['keysIssued', 'mattress', 'desk', 'chair', 'wardrobe'].map((item) => {
                          const ok = Boolean(activeAlloc.handoverChecklist?.[item]);
                          return (
                            <span
                              key={item}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium border ${
                                ok
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-50 text-slate-400 border-slate-200'
                              }`}
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> {item}
                            </span>
                          );
                        })}
                      </div>
                    </div>

                    <div className="pt-2 flex flex-wrap gap-3">
                      <Link
                        to={`/maintenance/qr/${activeAlloc.bed.room.qrToken}`}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-medium hover:bg-brand-700"
                      >
                        <Wrench className="w-4 h-4" /> Raise Room Maintenance Request
                      </Link>
                      <Link
                        to="/billing"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-sm font-medium hover:bg-slate-50"
                      >
                        <Receipt className="w-4 h-4" /> View Statements
                      </Link>
                    </div>
                  </div>
                ) : (
                  <p className="text-sm text-slate-500">
                    You do not have an active bed assignment right now. Contact your Accommodation Manager.
                  </p>
                )}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm space-y-4">
                <h2 className="font-semibold text-slate-900">Employee & Document Status</h2>
                <div className="text-sm space-y-2">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Employee ID</span>
                    <span className="font-medium">{resident.employeeId}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Department</span>
                    <span className="font-medium">{resident.department}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Contract Ends</span>
                    <span className="font-medium">
                      {new Date(resident.contractEndDate).toLocaleDateString()}
                    </span>
                  </div>
                  {resident.visaExpiryDate && (
                    <div className="flex justify-between">
                      <span className="text-slate-500">Visa Expiry</span>
                      <span className="font-medium text-amber-700">
                        {new Date(resident.visaExpiryDate).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <h3 className="font-semibold text-slate-900 mb-3">Recent Maintenance Tickets</h3>
                {resident.maintenanceRequests.length === 0 ? (
                  <p className="text-sm text-slate-500">No maintenance requests submitted.</p>
                ) : (
                  <div className="space-y-2.5">
                    {resident.maintenanceRequests.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between p-3 rounded-lg bg-slate-50"
                      >
                        <div>
                          <div className="text-sm font-medium text-slate-900">{m.title}</div>
                          <div className="text-xs text-slate-500">
                            {new Date(m.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                        <StatusBadge value={m.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm">
                <h3 className="font-semibold text-slate-900 mb-3">Recent Monthly Statements</h3>
                {resident.monthlyCharges.length === 0 ? (
                  <p className="text-sm text-slate-500">No billing statements yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {resident.monthlyCharges.map((c) => (
                      <div
                        key={c.id}
                        className="flex items-center justify-between p-3 rounded-lg bg-slate-50"
                      >
                        <div>
                          <div className="text-sm font-medium text-slate-900">{c.billingMonth}</div>
                          <div className="text-xs text-slate-500">Total: ${c.totalAmount}</div>
                        </div>
                        <StatusBadge value={c.status} />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  const mgr = data as ManagerDashboardData;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Operations Dashboard</h1>
          <p className="text-sm text-slate-500">
            Real-time occupancy, vacant beds, upcoming check-outs, and maintenance pipeline.
          </p>
        </div>
        <Link
          to="/ai-insights"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 shadow-sm self-start"
        >
          <Sparkles className="w-4 h-4" /> AI Forecast & Recommender
        </Link>
      </div>

      {/* Document Expiry Alert Banner */}
      {mgr.summary.documentExpiryAlertsCount > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 text-amber-900">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <div className="text-sm">
              <span className="font-semibold">
                {mgr.summary.documentExpiryAlertsCount} resident document(s)
              </span>{' '}
              (Visa or National ID) are expired or expiring within 60 days.
            </div>
          </div>
          <Link
            to="/residents"
            className="text-xs font-semibold text-amber-900 underline hover:text-amber-700 shrink-0"
          >
            Review Alerts →
          </Link>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between text-slate-500 text-sm font-medium">
            <span>Overall Occupancy</span>
            <div className="w-9 h-9 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-900 mt-2">
            {mgr.summary.overallOccupancyPct}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {mgr.summary.occupiedBeds} of {mgr.summary.totalBeds} beds occupied
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between text-slate-500 text-sm font-medium">
            <span>Vacant Beds</span>
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <BedDouble className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-emerald-600 mt-2">
            {mgr.summary.vacantBeds}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {mgr.summary.maintenanceBeds} beds under maintenance
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between text-slate-500 text-sm font-medium">
            <span>Upcoming Check-Outs</span>
            <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <CalendarClock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-slate-900 mt-2">
            {mgr.summary.upcomingCheckoutsCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">Scheduled or contract ends in 30d</div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm hover:shadow-md transition-all">
          <div className="flex items-center justify-between text-slate-500 text-sm font-medium">
            <span>Open Maintenance</span>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center">
              <Wrench className="w-4 h-4" />
            </div>
          </div>
          <div className="text-3xl font-extrabold text-rose-600 mt-2">
            {mgr.summary.openMaintenanceCount}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Pending billing: ${mgr.summary.pendingBillingAmount.toFixed(0)}
          </div>
        </div>
      </div>

      {/* Building Occupancy Breakdown */}
      <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-slate-900">Occupancy by Building</h2>
          <Link to="/properties" className="text-sm text-brand-600 font-medium hover:underline">
            Manage Buildings →
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {mgr.buildingStats.map((b) => (
            <div key={b.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-slate-900">{b.code}</span>
                <StatusBadge value={b.genderPolicy} />
              </div>
              <div className="text-xs text-slate-500 mb-3 truncate">{b.name}</div>
              <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden mb-2">
                <div
                  className="h-full bg-brand-600 rounded-full transition-all"
                  style={{ width: `${b.occupancyPct}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-slate-600">
                <span>
                  <strong className="text-slate-900">{b.occupancyPct}%</strong> occupied
                </span>
                <span>
                  {b.vacantBeds} vacant / {b.totalBeds} total
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Upcoming Check-Outs & Open Maintenance */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">Upcoming Check-Outs (Next 30 Days)</h2>
            <Link to="/allocations" className="text-sm text-brand-600 font-medium hover:underline">
              View All
            </Link>
          </div>
          {mgr.upcomingCheckouts.length === 0 ? (
            <p className="text-sm text-slate-500">No check-outs scheduled in the next 30 days.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {mgr.upcomingCheckouts.map((c) => (
                <div
                  key={`${c.residentId}-${c.source}`}
                  className="py-3 flex items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-medium text-slate-900">
                      {c.fullName}{' '}
                      <span className="text-xs text-slate-500">({c.employeeId})</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {c.buildingCode} · Room {c.roomNumber} · Bed {c.bedLabel}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-semibold text-slate-800">
                      {new Date(c.expectedDate).toLocaleDateString()}
                    </div>
                    <div className="text-[11px] text-slate-500">{c.source.replace(/_/g, ' ')}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-slate-900">Open Maintenance Requests</h2>
            <Link to="/maintenance" className="text-sm text-brand-600 font-medium hover:underline">
              Manage Queue
            </Link>
          </div>
          {mgr.openMaintenance.length === 0 ? (
            <p className="text-sm text-slate-500">All maintenance tickets are resolved.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {mgr.openMaintenance.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-slate-900 truncate">{m.title}</div>
                    <div className="text-xs text-slate-500">
                      {m.room.floor.building.code} Room {m.room.roomNumber} · {m.category}
                      {m.assignedTechnician ? ` · Tech: ${m.assignedTechnician}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <StatusBadge value={m.priority} />
                    <StatusBadge value={m.status} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
