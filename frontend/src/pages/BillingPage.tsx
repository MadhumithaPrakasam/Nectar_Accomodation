import React, { useEffect, useState } from 'react';
import { Calculator, Edit3 } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { MonthlyCharge } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';

export const BillingPage: React.FC = () => {
  const { user } = useAuth();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const currentYm = new Date().toISOString().slice(0, 7);
  const [billingMonth, setBillingMonth] = useState(currentYm);
  const [utilityDefault, setUtilityDefault] = useState(35);
  const [statements, setStatements] = useState<MonthlyCharge[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [editTarget, setEditTarget] = useState<MonthlyCharge | null>(null);
  const [editForm, setEditForm] = useState({
    utilityCharge: 0,
    deductionAmount: 0,
    deductionReason: '',
    status: 'PENDING' as 'PENDING' | 'PAID' | 'DEDUCTED_FROM_PAYROLL'
  });

  const loadStatements = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/billing/statements');
      setStatements(res.data.statements);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStatements();
  }, []);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      const res = await apiClient.post('/billing/generate', {
        billingMonth,
        defaultUtilityCharge: Number(utilityDefault)
      });
      setSuccess(
        `Generated/refreshed ${res.data.generatedCount} prorated statement(s) for ${billingMonth}.`
      );
      await loadStatements();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setError('');
    try {
      await apiClient.patch(`/billing/statements/${editTarget.id}`, {
        utilityCharge: Number(editForm.utilityCharge),
        deductionAmount: Number(editForm.deductionAmount),
        deductionReason: editForm.deductionReason || null,
        status: editForm.status
      });
      setEditTarget(null);
      setSuccess('Statement updated.');
      await loadStatements();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isStaff ? 'Rent & Deduction Statements' : 'My Monthly Statements'}
          </h1>
          <p className="text-sm text-slate-500">
            Automatically prorates partial-month stays and tracks utilities and payroll deductions.
          </p>
        </div>

        {isStaff && (
          <form
            onSubmit={handleGenerate}
            className="flex flex-wrap items-end gap-2 bg-white p-3 rounded-xl border border-slate-200 shadow-sm"
          >
            <div>
              <label className="block text-[11px] font-medium text-slate-500">Month</label>
              <input
                type="month"
                required
                value={billingMonth}
                onChange={(e) => setBillingMonth(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500">
                Default Utility ($)
              </label>
              <input
                type="number"
                min={0}
                value={utilityDefault}
                onChange={(e) => setUtilityDefault(Number(e.target.value))}
                className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
            >
              <Calculator className="w-4 h-4" /> Generate Statements
            </button>
          </form>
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
        <div className="text-sm text-slate-500">Loading billing statements...</div>
      ) : statements.length === 0 ? (
        <EmptyState
          title="No Monthly Statements"
          description="Generate statements for a billing month to view prorated rent calculations."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Month</th>
                <th className="px-4 py-3">Resident / Room</th>
                <th className="px-4 py-3">Days Occupied</th>
                <th className="px-4 py-3">Prorated Rent</th>
                <th className="px-4 py-3">Utilities / Deductions</th>
                <th className="px-4 py-3">Total</th>
                <th className="px-4 py-3">Status</th>
                {isStaff && <th className="px-4 py-3 text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {statements.map((s) => (
                <tr key={s.id} className="hover:bg-slate-50/70">
                  <td className="px-4 py-3 font-semibold text-slate-900">{s.billingMonth}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{s.resident?.fullName}</div>
                    <div className="text-xs text-slate-500">
                      {s.allocation?.bed?.room?.floor?.building?.code} · Room{' '}
                      {s.allocation?.bed?.room?.roomNumber} (Base ${s.baseMonthlyRate}/mo)
                    </div>
                  </td>
                  <td className="px-4 py-3 text-slate-700">
                    {s.daysOccupied} / {s.daysInMonth} days
                    {s.daysOccupied < s.daysInMonth && (
                      <span className="ml-1.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700">
                        PRORATED
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">
                    ${s.proratedRent.toFixed(2)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-600">
                    <div>Util: ${s.utilityCharge.toFixed(2)}</div>
                    {s.deductionAmount > 0 && (
                      <div className="text-rose-700">
                        Ded: ${s.deductionAmount.toFixed(2)} ({s.deductionReason || 'Adjustment'})
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 font-bold text-slate-900">
                    ${s.totalAmount.toFixed(2)}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge value={s.status} />
                  </td>
                  {isStaff && (
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => {
                          setEditTarget(s);
                          setEditForm({
                            utilityCharge: s.utilityCharge,
                            deductionAmount: s.deductionAmount,
                            deductionReason: s.deductionReason || '',
                            status: s.status
                          });
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Adjust
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdate}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">
              Update Statement: {editTarget.resident?.fullName} ({editTarget.billingMonth})
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Utility Charge ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={editForm.utilityCharge}
                  onChange={(e) =>
                    setEditForm({ ...editForm, utilityCharge: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Deduction / Fee ($)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={editForm.deductionAmount}
                  onChange={(e) =>
                    setEditForm({ ...editForm, deductionAmount: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Deduction Reason
              </label>
              <input
                value={editForm.deductionReason}
                onChange={(e) => setEditForm({ ...editForm, deductionReason: e.target.value })}
                placeholder="e.g., Lost room keycard"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={editForm.status}
                onChange={(e) =>
                  setEditForm({
                    ...editForm,
                    status: e.target.value as 'PENDING' | 'PAID' | 'DEDUCTED_FROM_PAYROLL'
                  })
                }
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="PENDING">PENDING</option>
                <option value="PAID">PAID</option>
                <option value="DEDUCTED_FROM_PAYROLL">DEDUCTED_FROM_PAYROLL</option>
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
              >
                Save Statement
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
