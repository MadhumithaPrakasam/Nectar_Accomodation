# HavenStaff — Staff Accommodation Management System

> **Nectar Software Engineer Internship Assessment**  
> An end-to-end, full-stack application to manage company staff accommodation: buildings, floors, rooms, beds, resident allocations, handover checklists, maintenance workflows, prorated monthly billing, and AI-powered bed planning.

---

## Table of Contents
1. [Problem & Core Features](#problem--core-features)
2. [Tech Stack & Rationale](#tech-stack--rationale)
3. [Architecture Diagram](#architecture-diagram)
4. [Database ER Diagram](#database-er-diagram)
5. [Quick Start (Under 5 Minutes)](#quick-start-under-5-minutes)
6. [Demo Login Credentials](#demo-login-credentials)
7. [Environment Variables](#environment-variables)
8. [API Documentation](#api-documentation)
9. [Business Rules & Edge Cases](#business-rules--edge-cases)
10. [Automated Tests](#automated-tests)
11. [Assumptions & Known Limitations](#assumptions--known-limitations)

---

## Problem & Core Features

Managing corporate staff housing across multiple buildings involves strict compliance rules (gender segregation, maintenance blocks, non-overlapping bed dates), accurate payroll deductions for partial-month stays, fast maintenance turnaround, and forward capacity planning.

### Implemented Features
- **Role-Based Access Control (`ADMIN`, `MANAGER`, `RESIDENT`)**:
  - JWT authentication with `bcryptjs` password hashing and server-side RBAC guards.
- **Property Hierarchy (`Building → Floor → Room → Bed`)**:
  - Track capacity, room type (`SINGLE`, `DOUBLE`, `SHARED_4`, `STUDIO`), amenities, monthly rates, gender policies, and live statuses (`AVAILABLE`, `OCCUPIED`, `UNDER_MAINTENANCE`, `RESERVED`).
- **Resident Directory & Document Alerts**:
  - Employee ID, department, nationality, gender, shift timing (`DAY`/`NIGHT`/`ROTATIONAL`), contract dates, plus **Visa/ID expiry alerts** (expired or expiring within 60 days).
  - **Bulk Import from Excel/CSV** (`.xlsx`, `.xls`, `.csv`) with downloadable CSV template and row-level validation reporting.
- **Allocations, Transfers & Handover Checklists**:
  - Assign residents to beds, check-in/check-out with furniture & key handover inventory, and execute **atomic room transfers** inside a database transaction.
- **Vacant Bed Search & Maintenance Workflow**:
  - Filter vacant beds by building, room type, gender policy, amenities, and rate.
  - Maintenance tickets (`OPEN → ASSIGNED → IN_PROGRESS → RESOLVED → CLOSED`) with technician assignment and **printable QR code badges per room** (`/maintenance/qr/:qrToken`).
- **Monthly Rent & Deduction Statements**:
  - Automatically calculates **prorated rent** for partial months using UTC calendar days, plus utility charges, damage/key deductions, and payroll/payment status tracking.
- **Role-Aware Dashboard**:
  - Managers/Admins see building occupancy %, vacant beds, upcoming 30-day check-outs, open maintenance requests, and expiry alerts. Residents see their assigned room, handover items, tickets, and statements.
- **AI Planning Suite (Real LLM + Zero-Key Fallback)**:
  - **Best Bed Recommender**: Ranks policy-compliant vacant beds (0–100 score) using department alignment, shift compatibility, worksite distance, and room type.
  - **Natural-Language Search**: Parses queries like *"free beds in Building B for 3 people from the same team"* and groups co-located floor clusters.
  - **3-Month Occupancy Forecast**: Projects occupancy from contract end dates, scheduled check-outs, and editable department hiring plans.

---

## Tech Stack & Rationale

| Layer | Technology | Why Chosen |
| :--- | :--- | :--- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS | Fast developer iteration, type-safe API contracts, clean responsive utility styling, mobile-friendly drawer layout. |
| **Backend** | Node.js 22, Express, TypeScript, Zod | Lightweight, clear controller/service separation, strict runtime schema validation with Zod. |
| **Database & ORM** | SQLite + Prisma ORM (`migrate` + `seed`) | Zero external daemon required for reviewers; real relational SQL schema with foreign keys, unique constraints, transactions, and deterministic migrations. |
| **Auth & Security** | `bcryptjs`, `jsonwebtoken`, `helmet`, `cors` | Standard stateless JWT auth with salted password hashing and role middleware. |
| **AI Integration** | Gemini / OpenAI REST + Deterministic Fallback | Works with real LLM APIs when keys are supplied, and fails gracefully to a transparent rule/NLP engine when offline or unkeyed. |
| **Testing & Docs** | Vitest, Supertest, Swagger UI (`openapi`) | Fast unit + end-to-end HTTP integration tests in one command; interactive API docs at `/api/docs`. |

---

## Architecture Diagram

```mermaid
flowchart LR
  User["Browser / Mobile (Admin, Manager, Resident)"] --> FE["React + Vite + Tailwind Frontend (:5173)"]
  FE -->|REST JSON + JWT Bearer| API["Express + TypeScript API (:4000)"]
  API --> Auth["JWT & RBAC Middleware"]
  API --> Zod["Zod Request Validation"]
  API --> Services["Domain Services (Property, Allocation, Billing, AI)"]
  Services -->|Prisma ORM| DB[("SQLite Relational DB")]
  Services -.->|Optional API Key| LLM["Gemini / OpenAI API"]
  Services -.->|Zero-Key / Error| Fallback["Deterministic Scoring & NLP Engine"]
```

---

## Database ER Diagram

```mermaid
erDiagram
  User ||--o| Resident : "optional link"
  Building ||--|{ Floor : contains
  Floor ||--|{ Room : contains
  Room ||--|{ Bed : contains
  Resident ||--o{ Allocation : holds
  Bed ||--o{ Allocation : assigned_to
  Room ||--o{ MaintenanceRequest : has
  Resident ||--o{ MaintenanceRequest : reports
  Allocation ||--o{ MonthlyCharge : billed_via
  Resident ||--o{ MonthlyCharge : owes

  User {
    string id PK
    string email UK
    string passwordHash
    string role
  }
  Building {
    string id PK
    string code UK
    string genderPolicy
    float distanceToWorksiteKm
  }
  Room {
    string id PK
    string roomNumber
    string roomType
    float monthlyRate
    string status
    string qrToken UK
  }
  Bed {
    string id PK
    string bedLabel
    string status
  }
  Resident {
    string id PK
    string employeeId UK
    string department
    string gender
    string shiftTiming
    datetime contractEndDate
    datetime visaExpiryDate
  }
  Allocation {
    string id PK
    datetime checkInDate
    datetime checkOutDate
    string status
    float monthlyRent
  }
  MonthlyCharge {
    string id PK
    string billingMonth
    int daysOccupied
    float proratedRent
    float totalAmount
    string status
  }
```

---

## Quick Start (Under 5 Minutes)

### Option A: Docker Compose (Recommended)
```bash
git clone <your-repo-url>
cd nectar-accommodation
docker compose up --build
```
- **Frontend UI**: [http://localhost:5173](http://localhost:5173)
- **Backend API**: [http://localhost:4000/api/health](http://localhost:4000/api/health)
- **Swagger API Docs**: [http://localhost:4000/api/docs](http://localhost:4000/api/docs)

*(Database migrations and sample seed data run automatically on container startup!)*

### Option B: Local Development (Node.js 20+ / 22)
1. **Backend setup**:
   ```bash
   cd backend
   cp .env.example .env
   npm install
   npm run setup      # Generates Prisma client, runs migrations, seeds sample data
   npm run dev        # Starts API on http://localhost:4000
   ```
2. **Frontend setup** (in a second terminal):
   ```bash
   cd frontend
   cp .env.example .env
   npm install
   npm run dev        # Starts UI on http://localhost:5173
   ```

---

## Demo Login Credentials

The login screen also includes **1-click quick-fill buttons** for all three roles:

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@nectar.local` | `Admin123!` | Full access: buildings, rooms, users, residents, allocations, billing, AI, bulk import |
| **Accommodation Manager** | `manager@nectar.local` | `Manager123!` | Manage rooms/maintenance status, residents, allocations, transfers, billing, AI tools |
| **Resident (Employee)** | `resident@nectar.local` | `Resident123!` | View own bed & handover checklist, raise QR/room maintenance tickets, view own statements |

---

## Environment Variables

See `.env.example`, `backend/.env.example`, and `frontend/.env.example`:

| Variable | Location | Description | Default |
| :--- | :--- | :--- | :--- |
| `PORT` | Backend | Express HTTP port | `4000` |
| `DATABASE_URL` | Backend | Prisma SQLite connection URI | `file:./dev.db` |
| `JWT_SECRET` | Backend | Secret key for signing JWT tokens | *(set in .env)* |
| `JWT_EXPIRES_IN` | Backend | Token expiration window | `7d` |
| `CORS_ORIGIN` | Backend | Allowed frontend origin(s) | `http://localhost:5173` |
| `GEMINI_API_KEY` | Backend | Optional Google Gemini key (leave blank for fallback mode) | `""` |
| `OPENAI_API_KEY` | Backend | Optional OpenAI key (leave blank for fallback mode) | `""` |
| `VITE_API_URL` | Frontend | Base URL for backend API | `http://localhost:4000/api` |

---

## API Documentation

Interactive **Swagger / OpenAPI 3.0** documentation is served live at:
- **`http://localhost:4000/api/docs`**

Key endpoints:
- `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/dashboard`
- `GET /api/properties/buildings`, `POST /api/properties/buildings`, `POST /api/properties/rooms`, `PATCH /api/properties/rooms/:id/status`, `GET /api/properties/beds/search`, `GET /api/properties/rooms/qr/:qrToken`
- `GET /api/residents`, `POST /api/residents`, `POST /api/residents/import`, `GET /api/residents/import/template`, `GET /api/residents/expiry-alerts`
- `GET /api/allocations`, `POST /api/allocations`, `POST /api/allocations/:id/checkout`, `POST /api/allocations/:id/transfer`
- `GET /api/maintenance`, `POST /api/maintenance`, `PATCH /api/maintenance/:id`
- `GET /api/billing/statements`, `POST /api/billing/generate`, `PATCH /api/billing/statements/:id`
- `POST /api/ai/recommend-bed`, `POST /api/ai/nl-search`, `GET /api/ai/forecast`, `GET|POST /api/ai/hiring-plans`

---

## Business Rules & Edge Cases

All critical rules are enforced **server-side** in `backend/src/services/property.service.ts`, `allocation.service.ts`, and `billing.service.ts`:

1. **No double-booking on overlapping dates (`409 BED_DATE_CONFLICT`)**: Checks all `ACTIVE` and `RESERVED` allocations on the target bed, treating open-ended stays (`checkOutDate = null`) as ongoing.
2. **Gender & building policy enforcement (`422 GENDER_POLICY_VIOLATION` / `ROOM_GENDER_CONFLICT`)**: Validates building policy (`MALE_ONLY`, `FEMALE_ONLY`, `MIXED`), room policy (`MALE`, `FEMALE`, `ANY`), and prevents mixing genders inside shared rooms on overlapping dates.
3. **Maintenance lock (`409 UNDER_MAINTENANCE`)**: Blocks allocating any bed inside a room or bed marked `UNDER_MAINTENANCE`, and prevents marking an occupied room under maintenance until residents are transferred or checked out.
4. **Check-out before check-in rejected (`400 INVALID_DATE_RANGE`)**: Rejected during allocation creation, check-out, and transfers.
5. **Prorated monthly charges**: Partial-month stays compute exact inclusive occupied UTC calendar days (`proratedRent = round(monthlyRate * daysOccupied / daysInMonth)`).

---

## Automated Tests

Run all unit and end-to-end API integration tests with a single command:

```bash
# From repo root:
npm test

# Or inside backend/:
cd backend && npm test
```

Tests run against an isolated temporary SQLite database (`prisma/test-integration.db`), verify all 5 server-side edge cases, RBAC boundaries, atomic transfers, proration math, and AI fallback endpoints.

---

## Assumptions & Known Limitations

- **Currency**: Rates and statements are stored as numeric USD values for clarity; multi-currency conversion is out of scope.
- **Database Engine**: SQLite was chosen for zero-config portability in local and Docker evaluation; switching Prisma's `datasource` provider to `postgresql` requires only updating `schema.prisma` and `DATABASE_URL`.
- **Single-Room Gender Mixing**: Even in `MIXED` buildings, shared rooms enforce single-gender co-occupancy on overlapping dates unless rooms are empty.
- **AI Fallback**: Without `GEMINI_API_KEY` or `OPENAI_API_KEY`, the AI module uses deterministic weighted scoring and regex/synonym NLP parsing; with a key set, it upgrades natural-language parsing and executive summaries automatically.

---

## Additional Documentation
- [AI & Design Notes](docs/AI_AND_DESIGN_NOTES.md)
- [Video Presentation & Review Guide](docs/PRESENTATION_GUIDE.md)
