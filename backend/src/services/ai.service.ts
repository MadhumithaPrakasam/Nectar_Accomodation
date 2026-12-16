import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { formatYearMonth, getMonthBounds, toUtcDayStart } from '../utils/dates';
import { evaluateBedEligibility } from './property.service';

export type AiMode = 'gemini' | 'openai' | 'fallback';

async function callLlmText(prompt: string): Promise<{ text: string; mode: AiMode } | null> {
  try {
    if (env.geminiApiKey) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        env.geminiModel
      )}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`;
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.2 }
        })
      });
      clearTimeout(timeout);
      if (resp.ok) {
        const data = (await resp.json()) as {
          candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
        };
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (text) return { text, mode: 'gemini' };
      }
    }

    if (env.openaiApiKey) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 9000);
      const resp = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.openaiApiKey}`
        },
        signal: controller.signal,
        body: JSON.stringify({
          model: env.openaiModel,
          temperature: 0.2,
          messages: [{ role: 'user', content: prompt }]
        })
      });
      clearTimeout(timeout);
      if (resp.ok) {
        const data = (await resp.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = data.choices?.[0]?.message?.content?.trim();
        if (text) return { text, mode: 'openai' };
      }
    }
  } catch {
    // Gracefully fall back to deterministic engine when network/API fails
  }
  return null;
}

export async function recommendBestBeds(params: {
  residentId?: string;
  gender?: 'MALE' | 'FEMALE';
  department?: string;
  shiftTiming?: 'DAY' | 'NIGHT' | 'ROTATIONAL';
  preferredRoomType?: string;
  checkInDate?: string;
}) {
  let profile = {
    fullName: 'Prospective Resident',
    gender: params.gender ?? 'MALE',
    department: params.department ?? 'Operations',
    shiftTiming: params.shiftTiming ?? 'DAY'
  };

  if (params.residentId) {
    const resident = await prisma.resident.findUnique({ where: { id: params.residentId } });
    if (resident) {
      profile = {
        fullName: resident.fullName,
        gender: resident.gender as 'MALE' | 'FEMALE',
        department: resident.department,
        shiftTiming: resident.shiftTiming as 'DAY' | 'NIGHT' | 'ROTATIONAL'
      };
    }
  }

  const checkIn = params.checkInDate ? toUtcDayStart(params.checkInDate) : toUtcDayStart(new Date());

  const beds = await prisma.bed.findMany({
    where: {
      status: { not: 'UNDER_MAINTENANCE' },
      room: { status: { not: 'UNDER_MAINTENANCE' } }
    },
    include: {
      allocations: { where: { status: { in: ['ACTIVE', 'RESERVED'] } } },
      room: {
        include: {
          floor: { include: { building: true } },
          beds: {
            include: {
              allocations: {
                where: { status: { in: ['ACTIVE', 'RESERVED'] } },
                include: {
                  resident: {
                    select: { id: true, gender: true, department: true, shiftTiming: true }
                  }
                }
              }
            }
          }
        }
      }
    }
  });

  // Also load floor-level residents to reward same-department proximity
  const activeAllocations = await prisma.allocation.findMany({
    where: { status: 'ACTIVE' },
    include: {
      resident: { select: { department: true, shiftTiming: true } },
      bed: { include: { room: { select: { floorId: true } } } }
    }
  });

  const floorDepartments = new Map<string, Set<string>>();
  for (const alloc of activeAllocations) {
    const set = floorDepartments.get(alloc.bed.room.floorId) ?? new Set<string>();
    set.add(alloc.resident.department.toLowerCase());
    floorDepartments.set(alloc.bed.room.floorId, set);
  }

  const scored = [];

  for (const bed of beds) {
    const check = evaluateBedEligibility({
      bed,
      residentGender: profile.gender,
      residentId: params.residentId,
      checkInDate: checkIn,
      checkOutDate: null
    });
    if (!check.eligible) continue;

    let score = 0;
    const reasons: string[] = [];

    // 1. Same department roommates or floor-mates (+30 max)
    const roommates = bed.room.beds.flatMap((b) =>
      b.allocations.filter((a) => a.status === 'ACTIVE').map((a) => a.resident)
    );
    const sameDeptRoommate = roommates.some(
      (r) => r.department.toLowerCase() === profile.department.toLowerCase()
    );
    const sameDeptFloor = floorDepartments
      .get(bed.room.floorId)
      ?.has(profile.department.toLowerCase());

    if (sameDeptRoommate) {
      score += 30;
      reasons.push(`Roommate in same department (${profile.department})`);
    } else if (sameDeptFloor) {
      score += 20;
      reasons.push(`${profile.department} colleagues already on ${bed.room.floor.label}`);
    } else {
      score += 5;
    }

    // 2. Shift timing compatibility (+25 max)
    if (roommates.length === 0) {
      score += 22;
      reasons.push('Empty room — zero shift-noise conflict');
    } else if (roommates.every((r) => r.shiftTiming === profile.shiftTiming)) {
      score += 25;
      reasons.push(`All roommates share ${profile.shiftTiming} shift`);
    } else {
      score += 6;
      reasons.push('Mixed shift schedule in room');
    }

    // 3. Distance to worksite (+20 max)
    const dist = bed.room.floor.building.distanceToWorksiteKm;
    const distScore = Math.max(0, Math.round(20 - dist * 2.5));
    score += distScore;
    reasons.push(`${dist} km from worksite`);

    // 4. Room type preference (+15 max)
    if (params.preferredRoomType) {
      if (bed.room.roomType === params.preferredRoomType) {
        score += 15;
        reasons.push(`Matches preferred ${params.preferredRoomType} room type`);
      }
    } else if (bed.room.roomType === 'SINGLE' || bed.room.roomType === 'DOUBLE') {
      score += 10;
    } else {
      score += 6;
    }

    // 5. Amenities richness (+10 max)
    const amenities: string[] = JSON.parse(bed.room.amenities || '[]');
    const amenityBonus = Math.min(10, amenities.length * 2);
    score += amenityBonus;

    scored.push({
      bedId: bed.id,
      bedLabel: bed.bedLabel,
      roomId: bed.room.id,
      roomNumber: bed.room.roomNumber,
      roomType: bed.room.roomType,
      monthlyRate: bed.room.monthlyRate,
      floorLabel: bed.room.floor.label,
      buildingName: bed.room.floor.building.name,
      buildingCode: bed.room.floor.building.code,
      distanceToWorksiteKm: dist,
      amenities,
      score: Math.min(100, score),
      reasons
    });
  }

  scored.sort((a, b) => b.score - a.score);
  const topRecommendations = scored.slice(0, 5);

  let mode: AiMode = 'fallback';
  let aiSummary =
    topRecommendations.length > 0
      ? `Top recommendation is ${topRecommendations[0].buildingCode} Room ${topRecommendations[0].roomNumber} (Bed ${topRecommendations[0].bedLabel}) with a ${topRecommendations[0].score}/100 fit score based on ${profile.department} alignment, ${profile.shiftTiming} shift compatibility, and ${topRecommendations[0].distanceToWorksiteKm} km worksite proximity.`
      : 'No policy-compliant vacant beds were found matching the resident profile.';

  if (topRecommendations.length > 0 && (env.geminiApiKey || env.openaiApiKey)) {
    const prompt = `You are a staff accommodation planner. Given resident profile (${JSON.stringify(
      profile
    )}) and top candidate beds (${JSON.stringify(
      topRecommendations.slice(0, 3)
    )}), write a concise 2-sentence recommendation explaining why the #1 bed is the best fit.`;
    const llm = await callLlmText(prompt);
    if (llm) {
      mode = llm.mode;
      aiSummary = llm.text;
    }
  }

  return {
    mode,
    profile,
    aiSummary,
    recommendations: topRecommendations
  };
}

export interface ParsedNlQuery {
  buildingHint?: string;
  minBedsNeeded: number;
  sameTeamGroup: boolean;
  gender?: 'MALE' | 'FEMALE';
  roomType?: 'SINGLE' | 'DOUBLE' | 'SHARED_4' | 'STUDIO';
  amenity?: string;
  maxRate?: number;
}

export function parseNlQueryDeterministic(query: string): ParsedNlQuery {
  const q = query.toLowerCase();

  // Extract building hint like "building b", "bld-b", "block a"
  let buildingHint: string | undefined;
  const bldMatch = /\b(?:building|bld|block)\s+([a-z0-9-]+)\b/i.exec(query);
  if (bldMatch) {
    buildingHint = bldMatch[1].toUpperCase();
  }

  // Extract number of beds/people e.g. "3 people", "for 4 staff", "2 beds"
  let minBedsNeeded = 1;
  const countMatch = /\b(\d+)\s*(?:people|persons|staff|employees|beds|team members|guys|women|men)\b/i.exec(
    q
  );
  if (countMatch) {
    minBedsNeeded = Math.max(1, Number(countMatch[1]));
  }

  const sameTeamGroup =
    minBedsNeeded > 1 ||
    /\b(same team|together|same room|same floor|group|team)\b/.test(q);

  let gender: 'MALE' | 'FEMALE' | undefined;
  if (/\b(female|women|woman|ladies|girl|girls)\b/.test(q)) gender = 'FEMALE';
  else if (/\b(male|men|man|gentlemen|guy|guys|boys)\b/.test(q)) gender = 'MALE';

  let roomType: ParsedNlQuery['roomType'];
  if (/\bsingle\b/.test(q)) roomType = 'SINGLE';
  else if (/\bdouble\b/.test(q)) roomType = 'DOUBLE';
  else if (/\bstudio\b/.test(q)) roomType = 'STUDIO';
  else if (/\bshared\b/.test(q)) roomType = 'SHARED_4';

  let amenity: string | undefined;
  if (/\bac\b|air[\s-]?condition/.test(q)) amenity = 'AC';
  else if (/wifi|wi-fi|internet/.test(q)) amenity = 'WiFi';
  else if (/kitchen/.test(q)) amenity = 'Kitchen';
  else if (/bath|ensuite/.test(q)) amenity = 'Bath';

  let maxRate: number | undefined;
  const rateMatch = /\b(?:under|below|max|<=?)\s*\$?(\d{2,5})\b/i.exec(q);
  if (rateMatch) {
    maxRate = Number(rateMatch[1]);
  }

  return {
    buildingHint,
    minBedsNeeded,
    sameTeamGroup,
    gender,
    roomType,
    amenity,
    maxRate
  };
}

export async function naturalLanguageSearch(query: string) {
  let parsed = parseNlQueryDeterministic(query);
  let mode: AiMode = 'fallback';

  if (env.geminiApiKey || env.openaiApiKey) {
    const prompt = `Extract JSON search filters from this accommodation query: "${query}".
Return ONLY raw JSON with keys: buildingHint (string|null, single letter or code like "B" or "BLD-B"), minBedsNeeded (number, default 1), sameTeamGroup (boolean), gender ("MALE"|"FEMALE"|null), roomType ("SINGLE"|"DOUBLE"|"SHARED_4"|"STUDIO"|null), amenity (string|null), maxRate (number|null).`;
    const llm = await callLlmText(prompt);
    if (llm) {
      try {
        const cleaned = llm.text.replace(/```json|```/g, '').trim();
        const json = JSON.parse(cleaned);
        parsed = {
          buildingHint: json.buildingHint || parsed.buildingHint,
          minBedsNeeded: Number(json.minBedsNeeded) || parsed.minBedsNeeded,
          sameTeamGroup: Boolean(json.sameTeamGroup ?? parsed.sameTeamGroup),
          gender: json.gender || parsed.gender,
          roomType: json.roomType || parsed.roomType,
          amenity: json.amenity || parsed.amenity,
          maxRate: json.maxRate ? Number(json.maxRate) : parsed.maxRate
        };
        mode = llm.mode;
      } catch {
        // Keep deterministic parse on malformed LLM JSON
      }
    }
  }

  const allBeds = await prisma.bed.findMany({
    where: {
      status: 'AVAILABLE',
      room: {
        status: { not: 'UNDER_MAINTENANCE' },
        ...(parsed.roomType ? { roomType: parsed.roomType } : {}),
        ...(parsed.maxRate ? { monthlyRate: { lte: parsed.maxRate } } : {})
      }
    },
    include: {
      allocations: { where: { status: { in: ['ACTIVE', 'RESERVED'] } } },
      room: {
        include: {
          floor: { include: { building: true } },
          beds: {
            include: {
              allocations: {
                where: { status: { in: ['ACTIVE', 'RESERVED'] } },
                include: {
                  resident: { select: { id: true, gender: true, department: true, shiftTiming: true } }
                }
              }
            }
          }
        }
      }
    }
  });

  const now = new Date();
  const filteredBeds = allBeds.filter((bed) => {
    const bld = bed.room.floor.building;
    if (parsed.buildingHint) {
      const hint = parsed.buildingHint.toLowerCase().trim();
      const escaped = hint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const codeLower = bld.code.toLowerCase();
      const matchesCode = codeLower === hint || codeLower.endsWith(`-${hint}`);
      const matchesName =
        new RegExp(`\\b(?:building|block)\\s+${escaped}\\b`, 'i').test(bld.name) ||
        bld.name.toLowerCase() === hint;
      if (!matchesCode && !matchesName) return false;
    }

    if (parsed.amenity) {
      const amenities: string[] = JSON.parse(bed.room.amenities || '[]');
      if (!amenities.some((a) => a.toLowerCase().includes(parsed.amenity!.toLowerCase()))) {
        return false;
      }
    }

    if (parsed.gender) {
      return evaluateBedEligibility({
        bed,
        residentGender: parsed.gender,
        checkInDate: now,
        checkOutDate: null
      }).eligible;
    }

    return true;
  });

  // Group beds by floor/building when searching for multiple team members
  const floorClusters = new Map<
    string,
    {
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
    }
  >();

  for (const bed of filteredBeds) {
    const key = bed.room.floor.id;
    const cluster = floorClusters.get(key) ?? {
      buildingCode: bed.room.floor.building.code,
      buildingName: bed.room.floor.building.name,
      floorLabel: bed.room.floor.label,
      availableCount: 0,
      beds: []
    };
    cluster.availableCount += 1;
    cluster.beds.push({
      bedId: bed.id,
      bedLabel: bed.bedLabel,
      roomNumber: bed.room.roomNumber,
      roomType: bed.room.roomType,
      monthlyRate: bed.room.monthlyRate
    });
    floorClusters.set(key, cluster);
  }

  const teamClusters = Array.from(floorClusters.values())
    .filter((c) => c.availableCount >= parsed.minBedsNeeded)
    .sort((a, b) => b.availableCount - a.availableCount);

  return {
    mode,
    query,
    parsedIntent: parsed,
    totalMatchingBeds: filteredBeds.length,
    teamClusters,
    beds: filteredBeds.map((b) => ({
      bedId: b.id,
      bedLabel: b.bedLabel,
      roomId: b.room.id,
      roomNumber: b.room.roomNumber,
      roomType: b.room.roomType,
      monthlyRate: b.room.monthlyRate,
      genderPolicy: b.room.genderPolicy,
      amenities: JSON.parse(b.room.amenities || '[]'),
      floorLabel: b.room.floor.label,
      buildingId: b.room.floor.building.id,
      buildingCode: b.room.floor.building.code,
      buildingName: b.room.floor.building.name
    }))
  };
}

export async function forecastOccupancy(monthsAhead = 3) {
  const [beds, activeAllocations, hiringPlans] = await Promise.all([
    prisma.bed.findMany({
      include: { room: true }
    }),
    prisma.allocation.findMany({
      where: { status: { in: ['ACTIVE', 'RESERVED'] } },
      include: { resident: true }
    }),
    prisma.hiringPlan.findMany()
  ]);

  const totalBeds = beds.length;
  const operationalBeds = beds.filter(
    (b) => b.status !== 'UNDER_MAINTENANCE' && b.room.status !== 'UNDER_MAINTENANCE'
  ).length;
  const currentOccupied = activeAllocations.filter((a) => a.status === 'ACTIVE').length;

  const baseDate = new Date();
  const projections = [];
  let runningOccupied = currentOccupied;

  for (let i = 1; i <= monthsAhead; i++) {
    const targetDate = new Date(Date.UTC(baseDate.getUTCFullYear(), baseDate.getUTCMonth() + i, 1));
    const ym = formatYearMonth(targetDate);
    const { start, end } = getMonthBounds(ym);

    // Departures = active allocations whose scheduled checkOutDate or resident contractEndDate falls in this month
    const expectedDepartures = activeAllocations.filter((a) => {
      const exitDate = a.checkOutDate ?? a.resident.contractEndDate;
      return exitDate >= start && exitDate <= end;
    }).length;

    const plannedHires = hiringPlans
      .filter((h) => h.targetMonth === ym)
      .reduce((sum, h) => sum + h.expectedHeadcount, 0);

    runningOccupied = Math.max(0, runningOccupied - expectedDepartures + plannedHires);
    const denominator = operationalBeds > 0 ? operationalBeds : 1;
    const occupancyPct = Math.round((runningOccupied / denominator) * 1000) / 10;

    let riskStatus: 'HEALTHY' | 'HIGH_UTILIZATION' | 'OVERCAPACITY_RISK' = 'HEALTHY';
    if (runningOccupied > operationalBeds) riskStatus = 'OVERCAPACITY_RISK';
    else if (occupancyPct >= 85) riskStatus = 'HIGH_UTILIZATION';

    projections.push({
      month: ym,
      startingOccupied: runningOccupied + expectedDepartures - plannedHires,
      expectedDepartures,
      plannedHires,
      projectedOccupied: runningOccupied,
      operationalBeds,
      vacantProjected: Math.max(0, operationalBeds - runningOccupied),
      shortfallBeds: Math.max(0, runningOccupied - operationalBeds),
      occupancyPct,
      riskStatus
    });
  }

  let mode: AiMode = 'fallback';
  const peak = projections.reduce(
    (max, p) => (p.occupancyPct > max.occupancyPct ? p : max),
    projections[0]
  );

  let aiNarrative = peak
    ? `Across the next ${monthsAhead} months, peak demand occurs in ${peak.month} at ${peak.occupancyPct}% occupancy (${peak.projectedOccupied}/${peak.operationalBeds} operational beds). ${
        peak.shortfallBeds > 0
          ? `Action needed: ${peak.shortfallBeds} additional beds or maintenance-room clearances are required to absorb planned hiring.`
          : `Current operational capacity can absorb scheduled onboarding with ${peak.vacantProjected} buffer beds remaining.`
      }`
    : 'Insufficient data to compute occupancy forecast.';

  if (projections.length > 0 && (env.geminiApiKey || env.openaiApiKey)) {
    const prompt = `You are a corporate housing operations advisor. Given these 3-month occupancy projections: ${JSON.stringify(
      projections
    )} (total beds: ${totalBeds}, operational: ${operationalBeds}), write a sharp 2-3 sentence executive summary with actionable recommendations.`;
    const llm = await callLlmText(prompt);
    if (llm) {
      mode = llm.mode;
      aiNarrative = llm.text;
    }
  }

  return {
    mode,
    currentSnapshot: {
      totalBeds,
      operationalBeds,
      currentOccupied,
      currentOccupancyPct:
        operationalBeds > 0 ? Math.round((currentOccupied / operationalBeds) * 1000) / 10 : 0
    },
    projections,
    aiNarrative
  };
}
