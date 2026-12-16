import React, { useEffect, useState } from 'react';
import { ArrowRightLeft, LogOut, Plus } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Allocation, Building, Resident } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';

export const AllocationsPage: React.FC = () => {
  const { user } = useAuth();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const [allocations, setAllocations] = useState<Allocation[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Assign Modal
  const [showAssign, setShowAssign] = useState(false);
  const [assignForm, setAssignForm] = useState({
    residentId: '',
    bedId: '',
    checkInDate: new Date().toISOString().slice(0, 10),
    checkOutDate: '',
    keysIssued: true,
    keyCount: 1,
    mattress: true,
    desk: true,
    chair: true,
    wardrobe: true,
    notes: ''
  });

  // Check-Out Modal
  const [checkoutTarget, setCheckoutTarget] = useState<Allocation | null>(null);
  const [checkoutDate, setCheckoutDate] = useState(new Date().toISOString().slice(0, 10));
  const [checkoutCondition, setCheckoutCondition] = useState('GOOD');
  const [checkoutNotes, setCheckoutNotes] = useState('');

  // Transfer Modal
  const [transferTarget, setTransferTarget] = useState<Allocation | null>(null);
  const [targetBedId, setTargetBedId] = useState('');
  const [transferDate, setTransferDate] = useState(new Date().toISOString().slice(0, 10));
  const [transferNotes, setTransferNotes] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const allocReq = apiClient.get('/allocations');
      if (isStaff) {
        const [aRes, rRes, bRes] = await Promise.all([
          allocReq,
          apiClient.get('/residents'),
          apiClient.get('/properties/buildings')
        ]);
        setAllocations(aRes.data.allocations);
        setResidents(rRes.data.residents);
        setBuildings(bRes.data.buildings);
        if (rRes.data.residents.length > 0 && !assignForm.residentId) {
          setAssignForm((prev) => ({ ...prev, residentId: rRes.data.residents[0].id }));
        }
      } else {
        const aRes = await allocReq;
        setAllocations(aRes.data.allocations);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const allBedsFlat = buildings.flatMap((b) =>
    b.floors.flatMap((f) =>
      f.rooms.flatMap((r) =>
        r.beds.map((bed) => ({
          id: bed.id,
          label: `${b.code} · Room ${r.roomNumber} · Bed ${bed.bedLabel} (${bed.status}, ${r.genderPolicy})`,
          status: bed.status
        }))
      )
    )
  );

  const handleAssignSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiClient.post('/allocations', {
        residentId: assignForm.residentId,
        bedId: assignForm.bedId,
        checkInDate: assignForm.checkInDate,
        checkOutDate: assignForm.checkOutDate || null,
        notes: assignForm.notes || undefined,
        handoverChecklist: {
          keysIssued: assignForm.keysIssued,
          keyCount: Number(assignForm.keyCount),
          mattress: assignForm.mattress,
          desk: assignForm.desk,
          chair: assignForm.chair,
          wardrobe: assignForm.wardrobe,
          conditionOnCheckIn: 'GOOD'
        }
      });
      setShowAssign(false);
      setSuccess('Bed allocated, handover recorded, and booking notification sent to resident.');
      await loadAll();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutTarget) return;
    setError('');
    setSuccess('');
    try {
      await apiClient.post(`/allocations/${checkoutTarget.id}/checkout`, {
        checkOutDate: checkoutDate,
        handoverChecklist: { conditionOnCheckOut: checkoutCondition },
        notes: checkoutNotes || undefined
      });
      setCheckoutTarget(null);
      setSuccess('Resident checked out and bed freed.');
      await loadAll();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget) return;
    setError('');
    setSuccess('');
    try {
      await apiClient.post(`/allocations/${transferTarget.id}/transfer`, {
        targetBedId,
        transferDate,
        notes: transferNotes || undefined
      });
      setTransferTarget(null);
      setSuccess('Resident transferred atomically to new bed.');
      await loadAll();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isStaff ? 'Allocations & Transfers' : 'My Stay History'}
          </h1>
          <p className="text-sm text-slate-500">
            Assign beds, enforce gender/maintenance/date policies, transfer rooms, and record
            handover checklists.
          </p>
        </div>
        {isStaff && (
          <button
            onClick={() => {
              if (!assignForm.bedId && allBedsFlat.length > 0) {
                const firstAvail = allBedsFlat.find((b) => b.status === 'AVAILABLE') ?? allBedsFlat[0];
                setAssignForm((p) => ({ ...p, bedId: firstAvail.id }));
              }
              setShowAssign(true);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 self-start"
          >
            <Plus className="w-4 h-4" /> Assign Bed / Check-In
          </button>
        )}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}
      {success && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
          {success}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Loading allocations...</div>
      ) : allocations.length === 0 ? (
        <EmptyState
          title="No Allocations Found"
          description="Assign a resident to an available bed to begin tracking stays."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Resident</th>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Check-In / Out</th>
                <th className="px-4 py-3">Rate</th>
                <th className="px-4 py-3">Status</th>
                {isStaff && <th className="px-4 py-3 text-right">Actions</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {allocations.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50/60">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-slate-900">
                      {a.resident?.fullName || 'Resident'}
                    </div>
                    <div className="text-xs text-slate-500">
                      {a.resident?.employeeId} · {a.resident?.department}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">
                      {a.bed?.room?.floor?.building?.code} · Room {a.bed?.room?.roomNumber}
                    </div>
                    <div className="text-xs text-slate-500">Bed {a.bed?.bedLabel}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-700">
                    <div>In: {new Date(a.checkInDate).toLocaleDateString()}</div>
                    <div>
                      Out:{' '}
                      {a.checkOutDate
                        ? new Date(a.checkOutDate).toLocaleDateString()
                        : 'Open-ended'}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-800">${a.monthlyRent}/mo</td>
                  <td className="px-4 py-3">
                    <StatusBadge value={a.status} />
                  </td>
                  {isStaff && (
                    <td className="px-4 py-3 text-right space-x-2">
                      {(a.status === 'ACTIVE' || a.status === 'RESERVED') && (
                        <>
                          <button
                            onClick={() => {
                              setTransferTarget(a);
                              const firstAvail =
                                allBedsFlat.find((b) => b.id !== a.bedId && b.status === 'AVAILABLE') ??
                                allBedsFlat[0];
                              setTargetBedId(firstAvail?.id || '');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <ArrowRightLeft className="w-3.5 h-3.5" /> Transfer
                          </button>
                          <button
                            onClick={() => setCheckoutTarget(a)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 text-xs font-medium text-rose-700 hover:bg-rose-50"
                          >
                            <LogOut className="w-3.5 h-3.5" /> Check Out
                          </button>
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Assign Bed Modal */}
      {showAssign && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleAssignSubmit}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">Assign Resident to Bed</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Resident</label>
              <select
                required
                value={assignForm.residentId}
                onChange={(e) => setAssignForm({ ...assignForm, residentId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {residents.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.employeeId} — {r.fullName} ({r.gender}, {r.department})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Target Bed (server enforces gender, maintenance & date rules)
              </label>
              <select
                required
                value={assignForm.bedId}
                onChange={(e) => setAssignForm({ ...assignForm, bedId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {allBedsFlat.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Check-In Date
                </label>
                <input
                  type="date"
                  required
                  value={assignForm.checkInDate}
                  onChange={(e) => setAssignForm({ ...assignForm, checkInDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Planned Check-Out (opt.)
                </label>
                <input
                  type="date"
                  value={assignForm.checkOutDate}
                  onChange={(e) => setAssignForm({ ...assignForm, checkOutDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="bg-slate-50 p-3 rounded-lg space-y-2">
              <div className="text-xs font-semibold text-slate-700">Inventory Handover</div>
              <div className="flex flex-wrap gap-3 text-xs">
                {(['keysIssued', 'mattress', 'desk', 'chair', 'wardrobe'] as const).map((item) => (
                  <label key={item} className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={assignForm[item]}
                      onChange={(e) => setAssignForm({ ...assignForm, [item]: e.target.checked })}
                    />
                    {item}
                  </label>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAssign(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
              >
                Confirm Allocation
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Check-Out Modal */}
      {checkoutTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCheckoutSubmit}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">
              Check Out: {checkoutTarget.resident?.fullName}
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Check-Out Date
              </label>
              <input
                type="date"
                required
                value={checkoutDate}
                onChange={(e) => setCheckoutDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Room Condition on Handover
              </label>
              <select
                value={checkoutCondition}
                onChange={(e) => setCheckoutCondition(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="EXCELLENT">EXCELLENT</option>
                <option value="GOOD">GOOD</option>
                <option value="MINOR_WEAR">MINOR WEAR</option>
                <option value="DAMAGE_REPORTED">DAMAGE REPORTED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Notes</label>
              <input
                value={checkoutNotes}
                onChange={(e) => setCheckoutNotes(e.target.value)}
                placeholder="Keys returned, inspection passed"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCheckoutTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-rose-600 text-white text-sm font-semibold"
              >
                Complete Check-Out
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Transfer Modal */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleTransferSubmit}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">
              Transfer {transferTarget.resident?.fullName}
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Target Bed</label>
              <select
                required
                value={targetBedId}
                onChange={(e) => setTargetBedId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {allBedsFlat.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Transfer Date</label>
              <input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Reason</label>
              <input
                value={transferNotes}
                onChange={(e) => setTransferNotes(e.target.value)}
                placeholder="Closer to Engineering team"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTransferTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
              >
                Execute Transfer
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
