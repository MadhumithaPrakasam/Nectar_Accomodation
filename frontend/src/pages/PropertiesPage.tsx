import React, { useEffect, useState } from 'react';
import { Building2, Plus, QrCode, Wrench } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { Building } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { QrCodeModal } from '../components/QrCodeModal';

export const PropertiesPage: React.FC = () => {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [selectedBuildingId, setSelectedBuildingId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  // QR Modal
  const [qrModal, setQrModal] = useState<{
    roomNumber: string;
    buildingName: string;
    qrToken: string;
  } | null>(null);

  // Add Building / Floor / Room modals
  const [showBuildingModal, setShowBuildingModal] = useState(false);
  const [newBld, setNewBld] = useState({
    code: '',
    name: '',
    address: '',
    genderPolicy: 'MIXED',
    distanceToWorksiteKm: 1.5,
    amenities: 'WiFi, AC, Laundry'
  });

  const [showRoomModal, setShowRoomModal] = useState(false);
  const [newRoom, setNewRoom] = useState({
    floorId: '',
    roomNumber: '',
    roomType: 'DOUBLE',
    capacity: 2,
    monthlyRate: 600,
    genderPolicy: 'ANY',
    amenities: 'WiFi, AC, Desk'
  });

  const fetchBuildings = async () => {
    try {
      const res = await apiClient.get('/properties/buildings');
      const list: Building[] = res.data.buildings;
      setBuildings(list);
      if (list.length > 0 && !selectedBuildingId) {
        setSelectedBuildingId(list[0].id);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBuildings();
  }, []);

  const selectedBuilding = buildings.find((b) => b.id === selectedBuildingId) ?? buildings[0];

  const handleToggleRoomMaintenance = async (roomId: string, currentStatus: string) => {
    setError('');
    setActionMsg('');
    const nextStatus = currentStatus === 'UNDER_MAINTENANCE' ? 'AVAILABLE' : 'UNDER_MAINTENANCE';
    try {
      await apiClient.patch(`/properties/rooms/${roomId}/status`, { status: nextStatus });
      setActionMsg(`Room status updated to ${nextStatus.replace(/_/g, ' ')}.`);
      await fetchBuildings();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleCreateBuilding = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await apiClient.post('/properties/buildings', {
        ...newBld,
        distanceToWorksiteKm: Number(newBld.distanceToWorksiteKm),
        amenities: newBld.amenities
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      });
      // Automatically create Floor 1 for convenience
      await apiClient.post('/properties/floors', {
        buildingId: res.data.building.id,
        floorNumber: 1,
        label: 'Floor 1'
      });
      setShowBuildingModal(false);
      setNewBld({
        code: '',
        name: '',
        address: '',
        genderPolicy: 'MIXED',
        distanceToWorksiteKm: 1.5,
        amenities: 'WiFi, AC, Laundry'
      });
      await fetchBuildings();
      setSelectedBuildingId(res.data.building.id);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiClient.post('/properties/rooms', {
        ...newRoom,
        capacity: Number(newRoom.capacity),
        monthlyRate: Number(newRoom.monthlyRate),
        amenities: newRoom.amenities
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
      });
      setShowRoomModal(false);
      await fetchBuildings();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  if (loading) return <div className="text-sm text-slate-500">Loading properties...</div>;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Buildings, Rooms & Beds</h1>
          <p className="text-sm text-slate-500">
            Hierarchy explorer: Building → Floor → Room → Bed, maintenance lock, and QR codes.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowBuildingModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="w-4 h-4" /> Add Building
          </button>
          {selectedBuilding && selectedBuilding.floors.length > 0 && (
            <button
              onClick={() => {
                setNewRoom((prev) => ({ ...prev, floorId: selectedBuilding.floors[0].id }));
                setShowRoomModal(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-brand-600 text-sm font-medium text-white hover:bg-brand-700"
            >
              <Plus className="w-4 h-4" /> Add Room
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}
      {actionMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-sm">
          {actionMsg}
        </div>
      )}

      {/* Building Tabs */}
      <div className="flex flex-wrap gap-2">
        {buildings.map((b) => (
          <button
            key={b.id}
            onClick={() => setSelectedBuildingId(b.id)}
            className={`px-4 py-2.5 rounded-xl border text-left transition-all ${
              selectedBuilding?.id === b.id
                ? 'bg-brand-600 text-white border-brand-600 shadow-sm'
                : 'bg-white text-slate-700 border-slate-200 hover:border-brand-300'
            }`}
          >
            <div className="flex items-center gap-2 font-semibold text-sm">
              <Building2 className="w-4 h-4" /> {b.code}
            </div>
            <div
              className={`text-xs mt-0.5 ${
                selectedBuilding?.id === b.id ? 'text-brand-100' : 'text-slate-500'
              }`}
            >
              {b.stats.occupiedBeds}/{b.stats.totalBeds} occupied ({b.stats.occupancyPct}%)
            </div>
          </button>
        ))}
      </div>

      {selectedBuilding && (
        <div className="space-y-5">
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="text-lg font-bold text-slate-900">{selectedBuilding.name}</h2>
                <StatusBadge value={selectedBuilding.genderPolicy} />
              </div>
              <p className="text-sm text-slate-500 mt-0.5">
                {selectedBuilding.address} · {selectedBuilding.distanceToWorksiteKm} km to worksite
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {selectedBuilding.amenities.map((a) => (
                <span
                  key={a}
                  className="px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 text-xs font-medium"
                >
                  {a}
                </span>
              ))}
            </div>
          </div>

          {selectedBuilding.floors.map((floor) => (
            <div key={floor.id} className="space-y-3">
              <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500">
                {floor.label}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {floor.rooms.map((room) => (
                  <div
                    key={room.id}
                    className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-base text-slate-900">
                              Room {room.roomNumber}
                            </span>
                            <StatusBadge value={room.status} />
                          </div>
                          <div className="text-xs text-slate-500 mt-1">
                            {room.roomType} · Cap {room.capacity} · ${room.monthlyRate}/mo · Policy:{' '}
                            <span className="font-medium text-slate-700">{room.genderPolicy}</span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() =>
                              setQrModal({
                                roomNumber: room.roomNumber,
                                buildingName: selectedBuilding.name,
                                qrToken: room.qrToken
                              })
                            }
                            title="View Room Maintenance QR Code"
                            className="p-2 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                          >
                            <QrCode className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleToggleRoomMaintenance(room.id, room.status)}
                            title={
                              room.status === 'UNDER_MAINTENANCE'
                                ? 'Restore Room to Available'
                                : 'Mark Room Under Maintenance'
                            }
                            className={`p-2 rounded-lg border text-xs font-medium ${
                              room.status === 'UNDER_MAINTENANCE'
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                : 'border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-700'
                            }`}
                          >
                            <Wrench className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1 mt-3">
                        {room.amenities.map((am) => (
                          <span
                            key={am}
                            className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px]"
                          >
                            {am}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100 grid grid-cols-2 gap-2">
                      {room.beds.map((bed) => {
                        const occupant = bed.allocations?.[0]?.resident;
                        return (
                          <div
                            key={bed.id}
                            className={`p-2.5 rounded-lg border text-xs ${
                              bed.status === 'AVAILABLE'
                                ? 'border-emerald-200 bg-emerald-50/50'
                                : bed.status === 'UNDER_MAINTENANCE'
                                ? 'border-rose-200 bg-rose-50/50'
                                : 'border-indigo-200 bg-indigo-50/50'
                            }`}
                          >
                            <div className="flex items-center justify-between font-semibold text-slate-800">
                              <span>Bed {bed.bedLabel}</span>
                              <span className="text-[10px] uppercase">{bed.status}</span>
                            </div>
                            <div className="text-[11px] text-slate-600 truncate mt-0.5">
                              {occupant
                                ? `${occupant.fullName} (${occupant.department})`
                                : bed.status === 'UNDER_MAINTENANCE'
                                ? 'Blocked for repair'
                                : 'Ready to assign'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {qrModal && (
        <QrCodeModal
          roomNumber={qrModal.roomNumber}
          buildingName={qrModal.buildingName}
          qrToken={qrModal.qrToken}
          onClose={() => setQrModal(null)}
        />
      )}

      {/* Add Building Modal */}
      {showBuildingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateBuilding}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">Add New Building</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Code</label>
                <input
                  required
                  placeholder="BLD-D"
                  value={newBld.code}
                  onChange={(e) => setNewBld({ ...newBld, code: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Gender Policy
                </label>
                <select
                  value={newBld.genderPolicy}
                  onChange={(e) => setNewBld({ ...newBld, genderPolicy: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="MIXED">MIXED</option>
                  <option value="MALE_ONLY">MALE_ONLY</option>
                  <option value="FEMALE_ONLY">FEMALE_ONLY</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Building Name</label>
              <input
                required
                placeholder="Building D — Executive Annex"
                value={newBld.name}
                onChange={(e) => setNewBld({ ...newBld, name: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Address</label>
              <input
                required
                placeholder="500 Harbor Drive"
                value={newBld.address}
                onChange={(e) => setNewBld({ ...newBld, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Worksite Dist (km)
                </label>
                <input
                  type="number"
                  step="0.1"
                  required
                  value={newBld.distanceToWorksiteKm}
                  onChange={(e) =>
                    setNewBld({ ...newBld, distanceToWorksiteKm: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Amenities</label>
                <input
                  value={newBld.amenities}
                  onChange={(e) => setNewBld({ ...newBld, amenities: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowBuildingModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
              >
                Create Building
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Room Modal */}
      {showRoomModal && selectedBuilding && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateRoom}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">
              Add Room to {selectedBuilding.code}
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Floor</label>
                <select
                  value={newRoom.floorId}
                  onChange={(e) => setNewRoom({ ...newRoom, floorId: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {selectedBuilding.floors.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Room Number</label>
                <input
                  required
                  placeholder="B-105"
                  value={newRoom.roomNumber}
                  onChange={(e) => setNewRoom({ ...newRoom, roomNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Type</label>
                <select
                  value={newRoom.roomType}
                  onChange={(e) => setNewRoom({ ...newRoom, roomType: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="SINGLE">SINGLE</option>
                  <option value="DOUBLE">DOUBLE</option>
                  <option value="SHARED_4">SHARED_4</option>
                  <option value="STUDIO">STUDIO</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Capacity</label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={newRoom.capacity}
                  onChange={(e) => setNewRoom({ ...newRoom, capacity: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Rate ($/mo)</label>
                <input
                  type="number"
                  min={1}
                  value={newRoom.monthlyRate}
                  onChange={(e) => setNewRoom({ ...newRoom, monthlyRate: Number(e.target.value) })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Gender Policy
                </label>
                <select
                  value={newRoom.genderPolicy}
                  onChange={(e) => setNewRoom({ ...newRoom, genderPolicy: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="ANY">ANY</option>
                  <option value="MALE">MALE</option>
                  <option value="FEMALE">FEMALE</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Amenities</label>
                <input
                  value={newRoom.amenities}
                  onChange={(e) => setNewRoom({ ...newRoom, amenities: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRoomModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
              >
                Create Room
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
