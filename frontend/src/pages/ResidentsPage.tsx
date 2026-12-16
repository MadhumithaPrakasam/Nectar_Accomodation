import React, { useEffect, useState } from 'react';
import { Download, Eye, FileSpreadsheet, Plus, Search, Upload, X } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { Resident } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';

export const ResidentsPage: React.FC = () => {
  const [residents, setResidents] = useState<Resident[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedResident, setSelectedResident] = useState<Resident | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showAddModal, setShowAddModal] = useState(false);
  const [form, setForm] = useState({
    employeeId: '',
    fullName: '',
    email: '',
    phone: '',
    department: 'Engineering',
    nationality: '',
    gender: 'MALE' as 'MALE' | 'FEMALE',
    shiftTiming: 'DAY' as 'DAY' | 'NIGHT' | 'ROTATIONAL',
    worksite: 'HQ Campus',
    contractStartDate: new Date().toISOString().slice(0, 10),
    contractEndDate: '2027-12-31',
    visaExpiryDate: '',
    idExpiryDate: ''
  });

  const [showImportModal, setShowImportModal] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importResult, setImportResult] = useState<{
    totalRows: number;
    createdCount: number;
    skippedCount: number;
    errors: Array<{ row: number; employeeId?: string; message: string }>;
  } | null>(null);

  const loadResidents = async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/residents');
      setResidents(res.data.residents);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadResidents();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiClient.post('/residents', {
        ...form,
        visaExpiryDate: form.visaExpiryDate || null,
        idExpiryDate: form.idExpiryDate || null
      });
      setShowAddModal(false);
      setSuccess(`Resident ${form.fullName} added.`);
      await loadResidents();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDownloadTemplate = async () => {
    try {
      const res = await apiClient.get('/residents/import/template', { responseType: 'blob' });
      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'residents_import_template.csv');
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleImportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!importFile) return;
    setError('');
    setImportResult(null);
    const data = new FormData();
    data.append('file', importFile);
    try {
      const res = await apiClient.post('/residents/import', data, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setImportResult(res.data);
      await loadResidents();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Resident Directory</h1>
          <p className="text-sm text-slate-500">
            Employee profiles, contract timelines, document expiry alerts, and bulk Excel/CSV import.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => {
              setImportResult(null);
              setShowImportModal(true);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Bulk Import Excel/CSV
          </button>
          <button
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 text-sm font-medium text-white hover:bg-brand-700"
          >
            <Plus className="w-4 h-4" /> Add Resident
          </button>
        </div>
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

      <div className="relative max-w-sm">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search by name, ID, email, or department..."
          className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-sm focus:ring-2 focus:ring-brand-500 outline-none"
        />
      </div>

      {loading ? (
        <div className="text-sm text-slate-500">Loading residents...</div>
      ) : residents.length === 0 ? (
        <EmptyState
          title="No Residents Found"
          description="Add residents individually or bulk import from an Excel/CSV sheet."
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-sm">
            <thead className="bg-slate-50 text-left text-xs font-semibold text-slate-500 uppercase tracking-wider">
              <tr>
                <th className="px-4 py-3">Employee</th>
                <th className="px-4 py-3">Dept / Shift</th>
                <th className="px-4 py-3">Gender / Nat.</th>
                <th className="px-4 py-3">Current Bed</th>
                <th className="px-4 py-3">Contract Ends</th>
                <th className="px-4 py-3">Document Alerts</th>
                <th className="px-4 py-3 text-right">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {residents
                .filter((r) => {
                  const q = searchTerm.toLowerCase().trim();
                  if (!q) return true;
                  return (
                    r.fullName.toLowerCase().includes(q) ||
                    r.employeeId.toLowerCase().includes(q) ||
                    r.email.toLowerCase().includes(q) ||
                    r.department.toLowerCase().includes(q)
                  );
                })
                .map((r) => {
                  const alloc = r.activeAllocation;
                  return (
                    <tr
                      key={r.id}
                      onClick={() => setSelectedResident(r)}
                      className="hover:bg-slate-50/90 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-slate-900">{r.fullName}</div>
                        <div className="text-xs text-slate-500">
                          {r.employeeId} · {r.email}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-800">{r.department}</div>
                        <div className="text-xs text-slate-500">
                          {r.shiftTiming} · {r.worksite}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge value={r.gender} />
                        <div className="text-xs text-slate-500 mt-1">{r.nationality}</div>
                      </td>
                      <td className="px-4 py-3">
                        {alloc?.bed ? (
                          <div>
                            <div className="font-medium text-slate-900">
                              {alloc.bed.room.floor.building.code} · {alloc.bed.room.roomNumber}
                            </div>
                            <div className="text-xs text-slate-500">Bed {alloc.bed.bedLabel}</div>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400 italic">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {new Date(r.contractEndDate).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3 space-y-1">
                        {r.visaAlert && r.visaAlert !== 'VALID' && r.visaAlert !== 'NONE' && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-slate-500">Visa:</span>
                            <StatusBadge value={r.visaAlert} />
                          </div>
                        )}
                        {r.idAlert && r.idAlert !== 'VALID' && r.idAlert !== 'NONE' && (
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] text-slate-500">ID:</span>
                            <StatusBadge value={r.idAlert} />
                          </div>
                        )}
                        {(r.visaAlert === 'VALID' || r.visaAlert === 'NONE') &&
                          (r.idAlert === 'VALID' || r.idAlert === 'NONE') && (
                            <StatusBadge value="VALID" />
                          )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedResident(r);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-white"
                        >
                          <Eye className="w-3.5 h-3.5" /> View
                        </button>
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add Resident Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl my-8"
          >
            <h3 className="text-lg font-bold text-slate-900">Add Employee Resident</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Employee ID</label>
                <input
                  required
                  placeholder="EMP-1010"
                  value={form.employeeId}
                  onChange={(e) => setForm({ ...form, employeeId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Full Name</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Phone</label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Department</label>
                <input
                  required
                  value={form.department}
                  onChange={(e) => setForm({ ...form, department: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Nationality</label>
                <input
                  required
                  value={form.nationality}
                  onChange={(e) => setForm({ ...form, nationality: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Gender</label>
                <select
                  value={form.gender}
                  onChange={(e) =>
                    setForm({ ...form, gender: e.target.value as 'MALE' | 'FEMALE' })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="MALE">MALE</option>
                  <option value="FEMALE">FEMALE</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Shift</label>
                <select
                  value={form.shiftTiming}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      shiftTiming: e.target.value as 'DAY' | 'NIGHT' | 'ROTATIONAL'
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="DAY">DAY</option>
                  <option value="NIGHT">NIGHT</option>
                  <option value="ROTATIONAL">ROTATIONAL</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Contract Start
                </label>
                <input
                  type="date"
                  required
                  value={form.contractStartDate}
                  onChange={(e) => setForm({ ...form, contractStartDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Contract End
                </label>
                <input
                  type="date"
                  required
                  value={form.contractEndDate}
                  onChange={(e) => setForm({ ...form, contractEndDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Visa Expiry (opt.)
                </label>
                <input
                  type="date"
                  value={form.visaExpiryDate}
                  onChange={(e) => setForm({ ...form, visaExpiryDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  ID Expiry (opt.)
                </label>
                <input
                  type="date"
                  value={form.idExpiryDate}
                  onChange={(e) => setForm({ ...form, idExpiryDate: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
              >
                Save Resident
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bulk Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">Bulk Import Residents (Excel / CSV)</h3>
            <p className="text-xs text-slate-500">
              Upload a `.xlsx`, `.xls`, or `.csv` file matching the template columns. Duplicate
              employee IDs or invalid rows are safely skipped and reported.
            </p>

            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-600 hover:underline"
            >
              <Download className="w-4 h-4" /> Download Sample CSV Template
            </button>

            <form onSubmit={handleImportSubmit} className="space-y-4">
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                required
                onChange={(e) => setImportFile(e.target.files?.[0] ?? null)}
                className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-brand-50 file:text-brand-700 hover:file:bg-brand-100"
              />

              {importResult && (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <div>
                    Processed: <strong>{importResult.totalRows}</strong> · Created:{' '}
                    <strong className="text-emerald-700">{importResult.createdCount}</strong> ·
                    Skipped: <strong className="text-rose-700">{importResult.skippedCount}</strong>
                  </div>
                  {importResult.errors.map((err, i) => (
                    <div key={i} className="text-rose-600">
                      Row {err.row} ({err.employeeId || 'N/A'}): {err.message}
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
                >
                  Close
                </button>
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
                >
                  <Upload className="w-4 h-4" /> Upload & Import
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Resident Details Modal */}
      {selectedResident && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedResident(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-xl relative my-8"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              onClick={() => setSelectedResident(null)}
              className="absolute right-4 top-4 text-slate-400 hover:text-slate-700"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-brand-600">
                  {selectedResident.employeeId}
                </span>
                <StatusBadge value={selectedResident.gender} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 mt-1">
                {selectedResident.fullName}
              </h3>
              <p className="text-sm text-slate-500">
                {selectedResident.department} · {selectedResident.shiftTiming} Shift ·{' '}
                {selectedResident.worksite}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3 bg-slate-50 p-4 rounded-xl text-sm">
              <div>
                <div className="text-xs text-slate-500">Email</div>
                <div className="font-medium text-slate-900 break-all">
                  {selectedResident.email}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Phone</div>
                <div className="font-medium text-slate-900">{selectedResident.phone}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Nationality</div>
                <div className="font-medium text-slate-900">{selectedResident.nationality}</div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Contract Period</div>
                <div className="font-medium text-slate-900">
                  {new Date(selectedResident.contractStartDate).toLocaleDateString()} –{' '}
                  {new Date(selectedResident.contractEndDate).toLocaleDateString()}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Visa Expiry</div>
                <div className="font-medium text-slate-900 flex items-center gap-1.5 mt-0.5">
                  {selectedResident.visaExpiryDate
                    ? new Date(selectedResident.visaExpiryDate).toLocaleDateString()
                    : 'Not set'}
                  {selectedResident.visaAlert && selectedResident.visaAlert !== 'NONE' && (
                    <StatusBadge value={selectedResident.visaAlert} />
                  )}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">ID Expiry</div>
                <div className="font-medium text-slate-900 flex items-center gap-1.5 mt-0.5">
                  {selectedResident.idExpiryDate
                    ? new Date(selectedResident.idExpiryDate).toLocaleDateString()
                    : 'Not set'}
                  {selectedResident.idAlert && selectedResident.idAlert !== 'NONE' && (
                    <StatusBadge value={selectedResident.idAlert} />
                  )}
                </div>
              </div>
            </div>

            <div className="border border-slate-200 rounded-xl p-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                Current Accommodation
              </div>
              {selectedResident.activeAllocation?.bed ? (
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div>
                    <div className="text-xs text-slate-500">Building & Room</div>
                    <div className="font-semibold text-slate-900">
                      {selectedResident.activeAllocation.bed.room.floor.building.code} · Room{' '}
                      {selectedResident.activeAllocation.bed.room.roomNumber}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Bed & Rate</div>
                    <div className="font-semibold text-slate-900">
                      Bed {selectedResident.activeAllocation.bed.bedLabel} ($
                      {selectedResident.activeAllocation.monthlyRent}/mo)
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Check-In Date</div>
                    <div className="font-medium text-slate-800">
                      {new Date(
                        selectedResident.activeAllocation.checkInDate
                      ).toLocaleDateString()}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Status</div>
                    <StatusBadge value={selectedResident.activeAllocation.status} />
                  </div>
                </div>
              ) : (
                <p className="text-sm text-slate-500 italic">
                  No active bed allocation yet. Assign a bed from Allocations or Vacant Bed Search.
                </p>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedResident(null)}
                className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
