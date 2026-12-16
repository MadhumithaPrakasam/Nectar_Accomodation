import React, { useEffect, useState } from 'react';
import { BedDouble, Bot, Plus, Search, Sparkles, Trash2, TrendingUp } from 'lucide-react';
import { apiClient, getApiErrorMessage } from '../api/client';
import { Resident } from '../types';
import { StatusBadge } from '../components/StatusBadge';

export const AiInsightsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'recommend' | 'nl-search' | 'forecast'>('recommend');
  const [residents, setResidents] = useState<Resident[]>([]);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Recommender state
  const [selectedResidentId, setSelectedResidentId] = useState('');
  const [preferredRoomType, setPreferredRoomType] = useState('');
  const [recLoading, setRecLoading] = useState(false);
  const [recResult, setRecResult] = useState<{
    mode: string;
    aiSummary: string;
    recommendations: Array<{
      bedId: string;
      bedLabel: string;
      roomNumber: string;
      roomType: string;
      monthlyRate: number;
      floorLabel: string;
      buildingCode: string;
      buildingName: string;
      distanceToWorksiteKm: number;
      score: number;
      reasons: string[];
    }>;
  } | null>(null);

  // NL Search state
  const [nlQuery, setNlQuery] = useState('free beds in Building B for 3 people from the same team');
  const [nlLoading, setNlLoading] = useState(false);
  const [nlResult, setNlResult] = useState<{
    mode: string;
    parsedIntent: Record<string, unknown>;
    totalMatchingBeds: number;
    teamClusters: Array<{
      buildingCode: string;
      buildingName: string;
      floorLabel: string;
      availableCount: number;
      beds: Array<{
        bedId: string;
        bedLabel: string;
        roomNumber: string;
        roomType: string;
        monthlyRate: number;
      }>;
    }>;
    beds: Array<{
      bedId: string;
      bedLabel: string;
      roomNumber: string;
      roomType: string;
      monthlyRate: number;
      buildingCode: string;
      floorLabel: string;
      amenities: string[];
    }>;
  } | null>(null);

  // Forecast state
  const [forecast, setForecast] = useState<{
    mode: string;
    currentSnapshot: {
      totalBeds: number;
      operationalBeds: number;
      currentOccupied: number;
      currentOccupancyPct: number;
    };
    projections: Array<{
      month: string;
      startingOccupied: number;
      expectedDepartures: number;
      plannedHires: number;
      projectedOccupied: number;
      operationalBeds: number;
      vacantProjected: number;
      shortfallBeds: number;
      occupancyPct: number;
      riskStatus: string;
    }>;
    aiNarrative: string;
  } | null>(null);
  const [hiringPlans, setHiringPlans] = useState<
    Array<{ id: string; department: string; targetMonth: string; expectedHeadcount: number; notes?: string }>
  >([]);
  const [newPlan, setNewPlan] = useState({
    department: 'Engineering',
    targetMonth: new Date(Date.now() + 32 * 24 * 60 * 60 * 1000).toISOString().slice(0, 7),
    expectedHeadcount: 3,
    notes: ''
  });

  const loadForecastAndPlans = async () => {
    try {
      const [fRes, pRes] = await Promise.all([
        apiClient.get('/ai/forecast'),
        apiClient.get('/ai/hiring-plans')
      ]);
      setForecast(fRes.data);
      setHiringPlans(pRes.data.plans);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  useEffect(() => {
    apiClient
      .get('/residents')
      .then((res) => {
        setResidents(res.data.residents);
        const unassigned = res.data.residents.find((r: Resident) => !r.activeAllocation);
        setSelectedResidentId(unassigned?.id || res.data.residents[0]?.id || '');
      })
      .catch((err) => setError(getApiErrorMessage(err)));
    loadForecastAndPlans();
  }, []);

  const handleRecommend = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setRecLoading(true);
    try {
      const res = await apiClient.post('/ai/recommend-bed', {
        residentId: selectedResidentId,
        ...(preferredRoomType ? { preferredRoomType } : {})
      });
      setRecResult(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setRecLoading(false);
    }
  };

  const handleQuickAssign = async (bedId: string) => {
    if (!selectedResidentId) return;
    setError('');
    setSuccess('');
    try {
      await apiClient.post('/allocations', {
        residentId: selectedResidentId,
        bedId,
        checkInDate: new Date().toISOString().slice(0, 10)
      });
      setSuccess('Resident successfully assigned to the AI-recommended bed!');
      await loadForecastAndPlans();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleNlSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNlLoading(true);
    try {
      const res = await apiClient.post('/ai/nl-search', { query: nlQuery });
      setNlResult(res.data);
    } catch (err) {
      setError(getApiErrorMessage(err));
    } finally {
      setNlLoading(false);
    }
  };

  const handleAddHiringPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await apiClient.post('/ai/hiring-plans', {
        ...newPlan,
        expectedHeadcount: Number(newPlan.expectedHeadcount)
      });
      setNewPlan((p) => ({ ...p, notes: '' }));
      await loadForecastAndPlans();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const handleDeletePlan = async (id: string) => {
    try {
      await apiClient.delete(`/ai/hiring-plans/${id}`);
      await loadForecastAndPlans();
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-brand-600" /> AI Planning & Smart Search
        </h1>
        <p className="text-sm text-slate-500">
          Powered by Gemini / OpenAI when API keys are configured, with zero-key deterministic
          intelligent fallback so every feature runs reliably offline.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'recommend', label: 'Best Bed Recommender', icon: BedDouble },
          { id: 'nl-search', label: 'Natural-Language Search', icon: Search },
          { id: 'forecast', label: '3-Month Occupancy Forecast', icon: TrendingUp }
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
                activeTab === tab.id
                  ? 'bg-brand-600 text-white'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4" /> {tab.label}
            </button>
          );
        })}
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

      {/* Tab 1: Recommender */}
      {activeTab === 'recommend' && (
        <div className="space-y-5">
          <form
            onSubmit={handleRecommend}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-4 items-end"
          >
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Select Resident
              </label>
              <select
                value={selectedResidentId}
                onChange={(e) => setSelectedResidentId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {residents.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.employeeId} — {r.fullName} ({r.department}, {r.shiftTiming}, {r.gender})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Preferred Room Type (optional)
              </label>
              <select
                value={preferredRoomType}
                onChange={(e) => setPreferredRoomType(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="">Any Room Type</option>
                <option value="SINGLE">SINGLE</option>
                <option value="DOUBLE">DOUBLE</option>
                <option value="SHARED_4">SHARED_4</option>
                <option value="STUDIO">STUDIO</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={recLoading}
              className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
            >
              <Bot className="w-4 h-4" />
              {recLoading ? 'Scoring Candidates...' : 'Recommend Best Bed'}
            </button>
          </form>

          {recResult && (
            <div className="space-y-4">
              <div className="bg-brand-50 border border-brand-200 rounded-xl p-4 flex items-start justify-between gap-3">
                <div className="text-sm text-brand-950">{recResult.aiSummary}</div>
                <span className="shrink-0 text-[11px] font-semibold uppercase px-2.5 py-1 rounded-full bg-white text-brand-700 border border-brand-200">
                  Mode: {recResult.mode}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {recResult.recommendations.map((rec, idx) => (
                  <div
                    key={rec.bedId}
                    className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="text-xs font-bold uppercase text-brand-600">
                            Rank #{idx + 1} · {rec.buildingCode}
                          </div>
                          <h3 className="text-lg font-bold text-slate-900">
                            Room {rec.roomNumber} · Bed {rec.bedLabel}
                          </h3>
                          <div className="text-xs text-slate-500">
                            {rec.floorLabel} · {rec.roomType} · ${rec.monthlyRate}/mo
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-2xl font-bold text-emerald-600">{rec.score}</div>
                          <div className="text-[10px] uppercase text-slate-400">Fit Score</div>
                        </div>
                      </div>
                      <ul className="mt-3 space-y-1 text-xs text-slate-600 list-disc list-inside">
                        {rec.reasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>

                    <button
                      onClick={() => handleQuickAssign(rec.bedId)}
                      className="mt-4 w-full py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-brand-600 transition-colors"
                    >
                      Assign Recommended Bed
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: NL Search */}
      {activeTab === 'nl-search' && (
        <div className="space-y-5">
          <form
            onSubmit={handleNlSearch}
            className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
          >
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500">
              Ask in Plain English
            </label>
            <div className="flex flex-col sm:flex-row gap-3">
              <input
                value={nlQuery}
                onChange={(e) => setNlQuery(e.target.value)}
                placeholder="e.g. free beds in Building B for 3 people from the same team"
                className="flex-1 rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <button
                type="submit"
                disabled={nlLoading}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700"
              >
                <Search className="w-4 h-4" /> {nlLoading ? 'Searching...' : 'Run AI Search'}
              </button>
            </div>
            <div className="flex flex-wrap gap-2 text-xs">
              {[
                'free beds in Building B for 3 people from the same team',
                'single AC room for female employee under 900',
                'available beds in Building A with WiFi'
              ].map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => setNlQuery(example)}
                  className="px-2.5 py-1 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700"
                >
                  "{example}"
                </button>
              ))}
            </div>
          </form>

          {nlResult && (
            <div className="space-y-4">
              <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-slate-600">
                  <span className="font-semibold text-slate-900">Parsed Intent:</span>{' '}
                  {JSON.stringify(nlResult.parsedIntent)}
                </div>
                <span className="text-[11px] font-semibold uppercase px-2.5 py-1 rounded-full bg-brand-50 text-brand-700">
                  Mode: {nlResult.mode} · {nlResult.totalMatchingBeds} bed(s)
                </span>
              </div>

              {nlResult.teamClusters.length > 0 && (
                <div className="space-y-2">
                  <h3 className="text-sm font-bold text-slate-800">
                    Co-located Team Floor Clusters
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {nlResult.teamClusters.map((c, idx) => (
                      <div
                        key={idx}
                        className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4"
                      >
                        <div className="font-bold text-slate-900">
                          {c.buildingCode} — {c.floorLabel} ({c.availableCount} beds available)
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {c.beds.map((b) => (
                            <span
                              key={b.bedId}
                              className="px-2.5 py-1 rounded bg-white border border-emerald-200 text-xs font-medium text-slate-800"
                            >
                              {b.roomNumber} · {b.bedLabel} (${b.monthlyRate})
                            </span>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {nlResult.beds.map((b) => (
                  <div key={b.bedId} className="bg-white rounded-xl border border-slate-200 p-4">
                    <div className="text-xs font-semibold text-brand-600">
                      {b.buildingCode} · {b.floorLabel}
                    </div>
                    <div className="font-bold text-slate-900">
                      Room {b.roomNumber} · Bed {b.bedLabel}
                    </div>
                    <div className="text-xs text-slate-500 mt-1">
                      {b.roomType} · ${b.monthlyRate}/mo
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Tab 3: Forecast */}
      {activeTab === 'forecast' && forecast && (
        <div className="space-y-6">
          <div className="bg-brand-50 border border-brand-200 rounded-xl p-4 flex items-start justify-between gap-3">
            <div className="text-sm text-brand-950">{forecast.aiNarrative}</div>
            <span className="shrink-0 text-[11px] font-semibold uppercase px-2.5 py-1 rounded-full bg-white text-brand-700 border border-brand-200">
              Mode: {forecast.mode}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {forecast.projections.map((p) => (
              <div
                key={p.month}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-lg font-bold text-slate-900">{p.month}</span>
                  <StatusBadge value={p.riskStatus} />
                </div>
                <div className="text-3xl font-bold text-brand-600">{p.occupancyPct}%</div>
                <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      p.riskStatus === 'OVERCAPACITY_RISK'
                        ? 'bg-rose-600'
                        : p.riskStatus === 'HIGH_UTILIZATION'
                        ? 'bg-amber-500'
                        : 'bg-brand-600'
                    }`}
                    style={{ width: `${Math.min(100, p.occupancyPct)}%` }}
                  />
                </div>
                <div className="text-xs text-slate-600 space-y-1 pt-1">
                  <div className="flex justify-between">
                    <span>Projected Occupied:</span>
                    <strong>
                      {p.projectedOccupied} / {p.operationalBeds} beds
                    </strong>
                  </div>
                  <div className="flex justify-between text-emerald-700">
                    <span>Contract Check-Outs:</span>
                    <strong>-{p.expectedDepartures}</strong>
                  </div>
                  <div className="flex justify-between text-indigo-700">
                    <span>Planned Hiring Arrivals:</span>
                    <strong>+{p.plannedHires}</strong>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Hiring Plans Input */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
            <h3 className="font-semibold text-slate-900">
              Hiring Plans Driving the 3-Month Forecast
            </h3>
            <form onSubmit={handleAddHiringPlan} className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              <input
                required
                placeholder="Department"
                value={newPlan.department}
                onChange={(e) => setNewPlan({ ...newPlan, department: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="month"
                required
                value={newPlan.targetMonth}
                onChange={(e) => setNewPlan({ ...newPlan, targetMonth: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min={1}
                required
                value={newPlan.expectedHeadcount}
                onChange={(e) =>
                  setNewPlan({ ...newPlan, expectedHeadcount: Number(e.target.value) })
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                placeholder="Notes (optional)"
                value={newPlan.notes}
                onChange={(e) => setNewPlan({ ...newPlan, notes: e.target.value })}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-brand-600"
              >
                <Plus className="w-4 h-4" /> Add Plan
              </button>
            </form>

            <div className="divide-y divide-slate-100">
              {hiringPlans.map((hp) => (
                <div key={hp.id} className="py-2.5 flex items-center justify-between text-sm">
                  <div>
                    <span className="font-semibold text-slate-900">{hp.targetMonth}</span> ·{' '}
                    <span>{hp.department}</span> ·{' '}
                    <span className="font-medium text-brand-700">
                      +{hp.expectedHeadcount} new hires
                    </span>
                    {hp.notes && <span className="text-xs text-slate-500 ml-2">({hp.notes})</span>}
                  </div>
                  <button
                    onClick={() => handleDeletePlan(hp.id)}
                    className="p-1.5 text-slate-400 hover:text-rose-600"
                    title="Remove Hiring Plan"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
