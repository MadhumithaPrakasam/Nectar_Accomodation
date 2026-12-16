import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { QrCode, Wrench } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';

export const QrMaintenancePage: React.FC = () => {
  const { qrToken } = useParams<{ qrToken: string }>();
  const navigate = useNavigate();

  const [roomInfo, setRoomInfo] = useState<{
    id: string;
    roomNumber: string;
    floor: { label: string; building: { code: string; name: string } };
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'PLUMBING',
    priority: 'HIGH'
  });

  useEffect(() => {
    async function loadRoom() {
      try {
        const res = await apiClient.get(`/properties/rooms/qr/${qrToken}`);
        setRoomInfo(res.data.room);
      } catch (err) {
        setError(getApiErrorMessage(err, 'Invalid room QR code'));
      } finally {
        setLoading(false);
      }
    }
    loadRoom();
  }, [qrToken]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomInfo) return;
    setError('');
    try {
      await apiClient.post('/maintenance', {
        roomId: roomInfo.id,
        ...form
      });
      navigate('/maintenance');
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  if (loading) return <div className="text-sm text-slate-500">Resolving room QR badge...</div>;

  if (!roomInfo) {
    return (
      <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
        {error || 'Room QR token not found.'}
      </div>
    );
  }

  return (
    <div className="max-w-lg mx-auto bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
      <div className="flex items-center gap-3">
        <div className="w-11 h-11 rounded-xl bg-brand-50 text-brand-600 flex items-center justify-center">
          <QrCode className="w-6 h-6" />
        </div>
        <div>
          <div className="text-xs font-semibold uppercase tracking-wider text-brand-600">
            QR Quick Maintenance Report
          </div>
          <h1 className="text-xl font-bold text-slate-900">
            {roomInfo.floor.building.code} · Room {roomInfo.roomNumber}
          </h1>
          <p className="text-xs text-slate-500">
            {roomInfo.floor.building.name} ({roomInfo.floor.label})
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Category</label>
            <select
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              <option value="PLUMBING">PLUMBING</option>
              <option value="ELECTRICAL">ELECTRICAL</option>
              <option value="HVAC">HVAC</option>
              <option value="FURNITURE">FURNITURE</option>
              <option value="CLEANING">CLEANING</option>
              <option value="OTHER">OTHER</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Priority</label>
            <select
              value={form.priority}
              onChange={(e) => setForm({ ...form, priority: e.target.value })}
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
          <label className="block text-xs font-medium text-slate-700 mb-1">Issue Title</label>
          <input
            required
            placeholder="e.g., Water heater not turning on"
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-1">Details</label>
          <textarea
            required
            rows={4}
            placeholder="Describe the issue..."
            value={form.description}
            onChange={(e) => setForm({ ...form, description: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold text-sm"
        >
          <Wrench className="w-4 h-4" /> Submit Ticket for Room {roomInfo.roomNumber}
        </button>
      </form>
    </div>
  );
};
