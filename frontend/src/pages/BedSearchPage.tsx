import React, { useEffect, useState } from 'react';
import { BedDouble, Search } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { Building, Resident } from '../types';
import { StatusBadge } from '../components/StatusBadge';
import { EmptyState } from '../components/EmptyState';

interface VacantBedResult {
  id: string;
  bedLabel: string;
  status: string;
  roomId: string;
  roomNumber: string;
  roomType: string;
  capacity: number;
  monthlyRate: number;
  genderPolicy: string;
  amenities: string[];
  floorLabel: string;
  buildingId: string;
  buildingCode: string;
  buildingName: string;
  buildingGenderPolicy: string;
  distanceToWorksiteKm: number;
}

export const BedSearchPage: React.FC = () => {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [residents, setResidents] = useState<Resident[]>([]);
  const [beds, setBeds] = useState<VacantBedResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [filters, setFilters] = useState({
    buildingId: '',
    roomType: '',
    gender: '',
    amenity: '',
    maxRate: ''
  });

  const [assignBed, setAssignBed] = useState<VacantBedResult | null>(null);
  const [selectedResidentId, setSelectedResidentId] = useState('');
  const [checkInDate, setCheckInDate] = useState(new Date().toISOString().slice(0, 10));

  const runSearch = async (activeFilters = filters) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (activeFilters.buildingId) params.set('buildingId', activeFilters.buildingId);
      if (activeFilters.roomType) params.set('roomType', activeFilters.roomType);
      if (activeFilters.gender) params.set('gender', activeFilters.gender);
      if (activeFilters.amenity) params.set('amenity', activeFilters.amenity);
      if (activeFilters.maxRate) params.set('maxRate', activeFilters.maxRate);

      const res = await apiClient.get(`/properties/beds/search?${params.toString()}`);
      setBeds(res.data.beds);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    Promise.all([apiClient.get('/properties/buildings'), apiClient.get('/residents')])
      .then(([bRes, rRes]) => {
        setBuildings(bRes.data.buildings);
        setResidents(rRes.data.residents);
        if (rRes.data.residents.length > 0) {
          setSelectedResidentId(rRes.data.residents[0].id);
        }
      })
      .catch((err) => setError(getApiErrorMessage(err)));
    runSearch();
  }, []);

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignBed) return;
    setError('');
    setSuccess('');
    try {
      await apiClient.post('/allocations', {
        residentId: selectedResidentId,
        bedId: assignBed.id,
        checkInDate
      });
      setSuccess(
        `Assigned resident to ${assignBed.buildingCode} Room ${assignBed.roomNumber} Bed ${assignBed.bedLabel}.`
      );
      setAssignBed(null);
      await runSearch();
    } catch (err) {
      setError(getApiErrorMessage(err));
      setAssignBed(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Search Vacant Beds</h1>
        <p className="text-sm text-slate-500">
          Filter available beds by building, room type, gender policy, amenities, and monthly rate.
        </p>
      </div>

      {/* Filters */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
        className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end"
      >
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Building</label>
          <select
            value={filters.buildingId}
            onChange={(e) => setFilters({ ...filters, buildingId: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">All Buildings</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.code} — {b.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Room Type</label>
          <select
            value={filters.roomType}
            onChange={(e) => setFilters({ ...filters, roomType: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Any Type</option>
            <option value="SINGLE">SINGLE</option>
            <option value="DOUBLE">DOUBLE</option>
            <option value="SHARED_4">SHARED_4</option>
            <option value="STUDIO">STUDIO</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Gender Rule</label>
          <select
            value={filters.gender}
            onChange={(e) => setFilters({ ...filters, gender: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          >
            <option value="">Any Gender</option>
            <option value="MALE">MALE</option>
            <option value="FEMALE">FEMALE</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Amenity</label>
          <input
            placeholder="e.g. AC, Kitchenette"
            value={filters.amenity}
            onChange={(e) => setFilters({ ...filters, amenity: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Max Rate ($)</label>
          <input
            type="number"
            placeholder="e.g. 650"
            value={filters.maxRate}
            onChange={(e) => setFilters({ ...filters, maxRate: e.target.value })}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <button
          type="submit"
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
        >
          <Search className="w-4 h-4" /> Search
        </button>
      </form>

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
        <div className="text-sm text-slate-500">Searching vacant beds...</div>
      ) : beds.length === 0 ? (
        <EmptyState
          title="No Matching Vacant Beds"
          description="Try broadening your room type, rate, or gender policy filters."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {beds.map((bed) => (
            <div
              key={bed.id}
              className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-semibold text-brand-600">{bed.buildingCode}</div>
                    <h3 className="text-base font-bold text-slate-900">
                      Room {bed.roomNumber} · Bed {bed.bedLabel}
                    </h3>
                    <div className="text-xs text-slate-500">
                      {bed.floorLabel} · {bed.distanceToWorksiteKm} km to worksite
                    </div>
                  </div>
                  <StatusBadge value={bed.roomType} />
                </div>

                <div className="mt-3 flex items-center justify-between text-sm">
                  <span className="font-semibold text-slate-900">${bed.monthlyRate}/month</span>
                  <StatusBadge value={bed.genderPolicy} />
                </div>

                <div className="mt-3 flex flex-wrap gap-1">
                  {bed.amenities.map((a) => (
                    <span
                      key={a}
                      className="px-2 py-0.5 rounded bg-slate-100 text-slate-600 text-[11px]"
                    >
                      {a}
                    </span>
                  ))}
                </div>
              </div>

              <button
                onClick={() => setAssignBed(bed)}
                className="mt-4 w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-brand-600 transition-colors"
              >
                <BedDouble className="w-4 h-4" /> Allocate This Bed
              </button>
            </div>
          ))}
        </div>
      )}

      {assignBed && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAssign}
            className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-bold text-slate-900">
              Allocate {assignBed.buildingCode} Room {assignBed.roomNumber} (Bed {assignBed.bedLabel})
            </h3>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Resident</label>
              <select
                value={selectedResidentId}
                onChange={(e) => setSelectedResidentId(e.target.value)}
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Check-In Date</label>
              <input
                type="date"
                required
                value={checkInDate}
                onChange={(e) => setCheckInDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAssignBed(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-sm"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold"
              >
                Confirm Assignment
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
