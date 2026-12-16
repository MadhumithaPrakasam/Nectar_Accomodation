# Video Presentation & Placement Review Guide (10–15 Minutes)

Use this structured walkthrough when recording your Nectar Internship Assessment video and preparing for the live technical review.

---

## Suggested Video Outline (12 Minutes)

### 1. Introduction (Face Camera On) — 1:30
- Introduce yourself and the problem: companies with large staff housing portfolios need a single source of truth for bed inventory, gender/building compliance, maintenance turnaround, prorated payroll deductions, and capacity planning.
- Briefly highlight the tech stack: React + TypeScript + Tailwind CSS frontend, Express + TypeScript REST API, Prisma + SQLite relational database, Zod validation, Vitest + Supertest automated tests, Swagger/OpenAPI docs, and Docker Compose.

### 2. Live Demo by Role — 5:30
1. **Manager Role (`manager@nectar.local` / `Manager123!`)**:
   - **Dashboard**: Point out per-building occupancy %, vacant beds, upcoming 30-day check-outs, open maintenance tickets, and the **60-day Document Expiry Alert** banner.
   - **Buildings & Rooms**: Open Building B, show Room `B-202` (`UNDER_MAINTENANCE`), and click the **QR icon** on Room `B-101` to show the printable QR maintenance badge.
   - **Residents & Bonus Bulk Import**: Show visa/ID expiry badges and open the **Bulk Import Excel/CSV** modal (download template).
   - **AI Features (`/ai-insights`)**:
     - Run **Best Bed Recommender** for unassigned resident `EMP-1006` (Carlos Mendoza, Engineering, DAY shift) — show why Building B or A-102 scores highest.
     - Run **Natural-Language Search**: `"free beds in Building B for 3 people from the same team"` — show the parsed intent and the co-located Floor 2 cluster (`B-201`).
     - Open **3-Month Occupancy Forecast** — add a temporary Hiring Plan (+6 hires) and watch the occupancy percentage & risk badge update live!
   - **Monthly Billing (`/billing`)**: Show `EMP-1002` (Rohan Sharma) with a mid-month check-in and **PRORATED** badge, then adjust a deduction or mark a statement `PAID`.

2. **Edge Cases Demo (On Server!) — 2:00**:
   - Go to **Allocations → Assign Bed / Check-In**:
     - **Edge Case 1 (Maintenance Lock)**: Try assigning any resident to `B-202 (UNDER_MAINTENANCE)` → show the `409 Conflict` server error banner.
     - **Edge Case 2 (Gender Policy)**: Try assigning a `MALE` resident (`EMP-1006`) to Building C (`FEMALE_ONLY`, room `C-102`) → show the `422` gender policy rejection.
     - **Edge Case 3 (Check-out before Check-in)**: Enter a check-out date earlier than check-in → show `400 Bad Request`.

3. **Resident Role (`resident@nectar.local` / `Resident123!`) — 1:30**:
   - Sign in as Resident (`Tariq Al-Mansoor`).
   - Show the **Resident Dashboard**: assigned room (`B-101 · B1`), handover inventory checklist, and document status.
   - Click **Raise Room Maintenance Request** (QR form `/maintenance/qr/RM-B101-QR`) and submit a ticket.
   - Open **Monthly Billing** and verify the resident can ONLY see their own statements (and cannot access `/properties` or `/ai-insights`).

4. **Admin Role (`admin@nectar.local` / `Admin123!`) — 0:30**:
   - Show Admin access to Buildings/Rooms creation and full system oversight.

### 3. Architecture, Database & Code Walkthrough — 2:30
- Show the **Mermaid ER Diagram** in `README.md` (`Building → Floor → Room → Bed`, `Resident ↔ Allocation ↔ MonthlyCharge`).
- Open `backend/src/services/property.service.ts` and walk through `evaluateBedEligibility()` — explain how keeping one pure policy validator prevents logic duplication across allocations, transfers, searches, and AI recommendations.
- Show `backend/tests/api.test.ts` and run `npm test` in the terminal (`14 passed`).

### 4. Challenges & Future Improvements — 1:00
- **Challenges**: Synchronizing room/bed status atomically during transfers, handling timezone-safe UTC day proration, and ensuring AI features degrade cleanly without paid API keys.
- **With More Time**: Add PostgreSQL row-level locking for multi-instance concurrency, PDF export for monthly statements, and automated email/Slack alerts for expiring visas.
