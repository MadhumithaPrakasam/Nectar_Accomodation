import React, { useEffect, useState } from 'react';
import { Plus, Wrench } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Building, MaintenanceRequest } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';

export const MaintenancePage: React.FC = () => {
  const { user } = useAuth();
  const isStaff = user?.role === 'ADMIN' || user?.role === 'MANAGER';

  const [requests, setRequests] = useState<MaintenanceRequest[]>([]);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [showCreate, setShowCreate] = useState(false);
  const [createForm, setCreateForm] = useState({
    roomId: '',
    title: '',
    description: '',
    category: 'HVAC',
    priority: 'MEDIUM'
  });

  const [editTarget, setEditTarget] = useState<MaintenanceRequest | null>(null);
  const [editForm, setEditForm] = useState({
    status: 'ASSIGNED',
    assignedTechnician: '',
    resolutionNotes: ''
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [mRes, bRes] = await Promise.all([
        apiClient.get('/maintenance'),
        apiClient.get('/properties/buildings')
      ]);
      setRequests(mRes.data.requests);
      setBuildings(bRes.data.buildings);
      const allRooms = bRes.data.buildings.flatMap((b: Building) =>
        b.floors.flatMap((f) => f.rooms)
      );
      if (allRooms.length > 0 && !createForm.roomId) {
        setCreateForm((p) => ({ ...p, roomId: allRooms[0].id }));
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const roomOptions = buildings.flatMap((b) =>
    b.floors.flatMap((f) =>
      f.rooms.map((r) => ({
        id: r.id,
        label: `${b.code} · Room ${r.roomNumber}`
      }))
    )
  );

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    try {
      await apiClient.post('/maintenance', createForm);
      setShowCreate(false);
      setCreateForm((p) => ({ ...p, title: '', description: '' }));
      setSuccess('Maintenance request submitted.');
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTarget) return;
    setError('');
    try {
      await apiClient.patch(`/maintenance/${editTarget.id}`, editForm);
      setEditTarget(null);
      setSuccess('Maintenance ticket updated.');
      await loadData();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Maintenance Requests</h1>
          <p className="text-sm text-slate-500">
            Track room repairs from resident submission to technician assignment and closure.
          </p>
        </div>
        <button
          onClick={() => setShowCreate(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 self-start"
        >
          <Plus className="w-4 h-4" /> Report Issue
        </button>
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
        <div className="text-sm text-slate-500">Loading maintenance tickets...</div>
      ) : requests.length === 0 ? (
        <EmptyState
          title="No Maintenance Tickets"
          description="All rooms are currently operating normally."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {requests.map((m) => (
            <div
              key={m.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">{m.title}</span>
                  <StatusBadge value={m.priority} />
                  <StatusBadge value={m.status} />
                </div>
                <p className="text-sm text-slate-600">{m.description}</p>
                <div className="text-xs text-slate-500 flex flex-wrap gap-3 pt-1">
                  <span>
                    Location: {m.room?.floor?.building?.code} Room {m.room?.roomNumber}
                  </span>
                  <span>Category: {m.category}</span>
                  {m.assignedTechnician && <span>Technician: {m.assignedTechnician}</span>}
                  {m.resolutionNotes && (
                    <span className="text-emerald-700">Resolution: {m.resolutionNotes}</span>
                  )}
                </div>
              </div>

              {isStaff && (
                <button
                  onClick={() => {
                    setEditTarget(m);
                    setEditForm({
                      status: m.status,
                      assignedTechnician: m.assignedTechnician || '',
                      resolutionNotes: m.resolutionNotes || ''
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 shrink-0 self-start md:self-center"
                >
                  <Wrench className="w-3.5 h-3.5" /> Assign / Update
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreate}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">Report Maintenance Issue</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Room</label>
              <select
                required
                value={createForm.roomId}
                onChange={(e) => setCreateForm({ ...createForm, roomId: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {roomOptions.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
                <select
                  value={createForm.category}
                  onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="HVAC">HVAC</option>
                  <option value="PLUMBING">PLUMBING</option>
                  <option value="ELECTRICAL">ELECTRICAL</option>
                  <option value="FURNITURE">FURNITURE</option>
                  <option value="CLEANING">CLEANING</option>
                  <option value="OTHER">OTHER</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
                <select
                  value={createForm.priority}
                  onChange={(e) => setCreateForm({ ...createForm, priority: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="URGENT">URGENT</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Title</label>
              <input
                required
                placeholder="e.g., Shower drain clogged"
                value={createForm.title}
                onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Description</label>
              <textarea
                required
                rows={3}
                value={createForm.description}
                onChange={(e) => setCreateForm({ ...createForm, description: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
              >
                Submit Ticket
              </button>
            </div>
          </form>
        </div>
      )}

      {editTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdate}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">Update Maintenance Ticket</h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
              <select
                value={editForm.status}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="OPEN">OPEN</option>
                <option value="ASSIGNED">ASSIGNED</option>
                <option value="IN_PROGRESS">IN_PROGRESS</option>
                <option value="RESOLVED">RESOLVED</option>
                <option value="CLOSED">CLOSED</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Assigned Technician
              </label>
              <input
                value={editForm.assignedTechnician}
                onChange={(e) => setEditForm({ ...editForm, assignedTechnician: e.target.value })}
                placeholder="e.g., Samir K. (HVAC)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Resolution Notes
              </label>
              <textarea
                rows={3}
                value={editForm.resolutionNotes}
                onChange={(e) => setEditForm({ ...editForm, resolutionNotes: e.target.value })}
                placeholder="Parts replaced, tested OK"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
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
                Save Update
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
