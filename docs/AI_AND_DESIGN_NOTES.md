# Architecture, Design Decisions & AI Implementation Notes

## 1. Key Architectural Decisions

### Single Source of Truth for Policy Validation
Rather than duplicating date-overlap, maintenance-lock, or gender-policy rules across endpoints, all eligibility checks live in one function:
- `evaluateBedEligibility()` in `backend/src/services/property.service.ts`

It is reused by:
1. `POST /api/allocations` (initial assignment/check-in)
2. `POST /api/allocations/:id/transfer` (atomic room transfer)
3. `GET /api/properties/beds/search` (vacant bed search)
4. `POST /api/ai/recommend-bed` & `POST /api/ai/nl-search` (ensuring AI never suggests a policy-violating bed!)

### Atomic Transfers via Prisma Transactions
A room transfer closes the old allocation (`TRANSFERRED`, sets `checkOutDate = transferDate`), creates the new `ACTIVE` allocation on the target bed, and recalculates statuses for both the source and destination rooms inside a single `prisma.$transaction(...)`. If any rule fails (e.g., target room under maintenance or gender conflict), the entire transfer rolls back cleanly.

### UTC Calendar Day Proration
All date comparisons and proration math in `backend/src/utils/dates.ts` normalize dates to UTC day boundaries (`toUtcDayStart`). This prevents off-by-one-day bugs caused by server vs. browser timezone offsets.

---

## 2. AI Architecture (Model + Deterministic Fallback)

Every AI endpoint checks for `GEMINI_API_KEY` or `OPENAI_API_KEY` at runtime:
- **Live LLM Mode (`gemini` / `openai`)**: Uses `fetch` with a 9-second `AbortController` timeout.
- **Fallback Mode (`fallback`)**: Automatically engages when no API key is set OR if the external API times out/errors, ensuring reviewers can run the entire app with zero paid keys.

### Feature A: Best Bed Recommender (`POST /api/ai/recommend-bed`)
1. **Hard Filter**: Runs `evaluateBedEligibility()` to eliminate beds with date conflicts, maintenance locks, or gender policy violations.
2. **Weighted Scoring (0–100)**:
   - **Same Department Alignment (up to 30 pts)**: +30 if a roommate is in the same department, +20 if colleagues live on the same floor.
   - **Shift Timing Compatibility (up to 25 pts)**: +25 if all roommates share the same shift (`DAY`/`NIGHT`/`ROTATIONAL`), +22 if the room is currently empty.
   - **Worksite Proximity (up to 20 pts)**: `max(0, round(20 - distanceToWorksiteKm * 2.5))`.
   - **Room Type Match (up to 15 pts)**: +15 when matching the requested room type.
   - **Amenities Bonus (up to 10 pts)**: +2 per amenity up to 10.
3. **Rationale**: If an LLM key is present, prompts the model with the top-3 scored candidates to generate a 2-sentence explanation; otherwise returns the transparent rule-based summary.

### Feature B: Natural-Language Search (`POST /api/ai/nl-search`)
- **Prompt Strategy (LLM Mode)**: Instructs the model to return strict JSON (`buildingHint`, `minBedsNeeded`, `sameTeamGroup`, `gender`, `roomType`, `amenity`, `maxRate`) so the actual database query remains SQL-backed and deterministic (no hallucinated rooms!).
- **Fallback NLP Parser (`parseNlQueryDeterministic`)**: Uses regex and domain synonym patterns to extract building identifiers (`Building B` → `B`), team counts (`3 people` → `3`), group intent (`same team`), gender, room type, amenities, and rate caps.
- **Team Clustering**: When `minBedsNeeded > 1`, groups matching beds by floor so managers see co-located beds immediately.

### Feature C: 3-Month Occupancy Forecast (`GET /api/ai/forecast`)
- Starts from current active occupied beds and operational bed capacity (excluding beds under maintenance).
- For each of the next 3 months (`Month +1..+3`), subtracts expected departures (`Allocation.checkOutDate` or `Resident.contractEndDate` falling within that month) and adds `HiringPlan.expectedHeadcount` for that month.
- Flags risk tiers: `HEALTHY` (<85%), `HIGH_UTILIZATION` (85–100%), and `OVERCAPACITY_RISK` (>100%).
