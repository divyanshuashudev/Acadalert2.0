# AcadAlert

**AcadAlert** is a full-stack academic attendance, performance analytics, parent alert dispatch, and AI student mentorship portal built with React, TypeScript, Express, Three.js, and the Gemini API.

It enforces strict role-based workspace isolation between **Faculty / Admin** and **Student** accounts, pairs explainable machine-learning risk predictions with interactive simulations, and lets faculty dispatch instant PDF reports and warnings to parents when attendance or internal marks drop below institutional thresholds.

---

## Key Features

### Faculty & Admin Portal
- **Cohort Overview & Interactive 3D Landscape**: Live KPI metrics, attendance vs. marks scatter analysis, risk-tier distribution charts, and an interactive Three.js 3D cohort observatory (`Cohort3DLandscape`) with dynamic attendance and pass-mark cutoff walls.
- **Direct Parent Alerts & PDF Dispatch**: Stores both student and parent phone numbers (`PATCH /api/students/:studentId/contacts`). Any student falling below the configured attendance or marks threshold gets a one-click **Send PDF & Warning** action that generates an individualized academic PDF report (`jsPDF`) and dispatches an alert via webhook, Twilio SMS, WhatsApp Web, or native SMS.
- **Explainable At-Risk ML Studio**: Standardized Logistic Regression pipeline (`server/mlPipeline.ts`) with per-feature log-odds attribution and a live **What-If Recovery Simulator** to preview how attendance or marks improvements reduce student risk.
- **Subject Analytics & PDF Report Center**: Cross-subject attendance/marks breakdowns, detailed student rosters, and downloadable formatted academic transcripts.
- **Spreadsheet Ingestion & Live Google Sheets Sync**: Upload CSV or Excel (`.xlsx`) attendance/marks files with schema validation and quarantine diagnostics, or connect via client-side Google OAuth to create, link, pull, and push records directly with Google Sheets API v4 (plus an HMAC-signed `/api/sheets-sync` webhook for Google Apps Script).

### Student Portal (Role-Isolated)
- **Personal Academic Dashboard**: Displays only the signed-in student's attendance percentage, internal marks average, risk standing, subject-by-subject 75% attendance target trackers, and exact classes needed to recover.
- **AcadAlert Mentor Owl (AI Academic Mentor)**: Server-side streaming SSE chatbot (`POST /api/mentor/chat`) powered by `@google/genai` (`gemini-4-hydrogen`). Grounded in the student's live attendance counts, assessment marks, missing submissions, and risk drivers to provide concrete recovery plans, 7-day study schedules, and advisor email drafts.
- **Subjects & Trends + Personal PDF Report**: Track assessment trends across subjects and download a personal academic summary PDF at any time.

---

## Tech Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS v4, Recharts, Three.js, Lucide Icons, `jspdf` + `jspdf-autotable`
- **Backend**: Node.js, Express 5 (`tsx server.ts` serving both `/api/*` routes and Vite middleware in development), stateless HMAC-SHA256 session cookies/headers
- **AI Integration**: `@google/genai` SDK (Server-Sent Events streaming on `/api/mentor/chat`)
- **Data & Sync**: In-memory transactional store (`server/dataStore.ts`) with optional Supabase mirroring (`@supabase/supabase-js`), `xlsx` spreadsheet parser, and Google Sheets API v4

---

## Getting Started

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in the required keys:

```bash
cp .env.example .env
```

| Variable | Required | Description |
| :--- | :--- | :--- |
| `PORT` | No | Server port (defaults to `3000`) |
| `SESSION_SECRET` | Recommended | Secret used to sign stateless HMAC-SHA256 session tokens |
| `SHEETS_WEBHOOK_SECRET` | Optional | Shared secret for verifying HMAC signatures on `POST /api/sheets-sync` |
| `GEMINI_API_KEY` / `MENTOR_GEMINI_API_KEY` | For AI Mentor | Server-side Gemini API key (`MENTOR_GEMINI_API_KEY` can be used where `GEMINI_API_KEY` is reserved) |
| `PARENT_ALERT_WEBHOOK_URL` | Optional | Webhook URL for automated parent warning + PDF payload delivery |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` | Optional | Twilio credentials for automated SMS parent warnings |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Optional | Optional Supabase backend mirror credentials |

### 3. Run the Application

**Development (Express + Vite HMR-disabled SPA middleware on port 3000):**
```bash
npm run dev
```

**Type-check / Lint:**
```bash
npm run lint
```

**Production Build & Start:**
```bash
npm run build
NODE_ENV=production npm start
```

### 4. Deploying on Vercel
The repository includes `vercel.json` and `api/index.ts`, which build the Vite frontend into `dist/` and automatically serve all `/api/*` endpoints (including `/api/auth/login` and `/api/mentor/chat`) via Vercel Serverless Functions. Add `SESSION_SECRET` and `GEMINI_API_KEY` (or `MENTOR_GEMINI_API_KEY`) in your Vercel Project **Settings → Environment Variables** and redeploy.

---

## Demo Credentials

The sign-in page includes quick-fill buttons for both demo roles:

- **Faculty Portal**: `faculty@sw12.edu` / `Faculty@1234`
- **Student Portal**: `stu001@sw12.edu` / `Student@1234`

---

## API Routes Overview

| Area | Endpoints |
| :--- | :--- |
| **Auth** | `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| **Academic Data** | `GET /api/data/overall`, `GET /api/data/subjects-summary`, `GET /api/data/attendance`, `GET /api/data/marks`, `GET /api/data/subjects`, `GET /api/data/ingestion-logs` |
| **ML Risk Engine** | `POST /api/ml/rescore`, `POST /api/ml/simulate` |
| **Ingestion** | `POST /api/ingestion/preview`, `POST /api/ingestion/commit`, `GET /api/sample/:filename` |
| **Google Sheets** | `GET /api/google-sheets/status`, `POST /api/google-sheets/create`, `POST /api/google-sheets/link`, `POST /api/google-sheets/sync`, `POST /api/google-sheets/push`, `POST /api/sheets-sync` |
| **Contacts & Alerts** | `PATCH /api/students/:studentId/contacts`, `GET /api/notifications/parent-alerts`, `POST /api/notifications/parent-alert` |
| **AI Mentor** | `POST /api/mentor/chat` |

---

## Project Structure

```text
├── server.ts                  # Express server, API routes, Vite/static mounting
├── server/
│   ├── dataStore.ts           # Stateful roster, HMAC sessions, attendance & marks store
│   ├── ingestion.ts           # CSV/XLSX parser, validation, and quarantine pipeline
│   ├── mlPipeline.ts          # Standardized Logistic Regression risk scoring & attribution
│   ├── mentorChat.ts          # Server-side Gemini SSE mentor streaming & context builder
│   ├── googleSheetsSync.ts    # Google Sheets API v4 create, link, pull, and push helpers
│   └── supabaseMirror.ts      # Optional Supabase database synchronization
├── src/
│   ├── App.tsx                # Root auth session shell & role-based navigation router
│   ├── components/
│   │   ├── AcadAlertBrand.tsx # Custom AcadAlert logo lockup & mascot assets
│   │   ├── Sidebar.tsx        # Role-aware navigation sidebar & mobile drawer
│   │   ├── ThemeComponents.tsx# Shared HeroBanner, KpiCard, RiskPill, and palette
│   │   └── three/             # 3D Cohort Risk & Threshold Observatory
│   ├── views/
│   │   ├── AuthLogin.tsx      # AcadAlert brand showcase & role portal login
│   │   ├── faculty/           # Overview, SubjectAnalytics, AtRiskMl, UploadSync, Reports
│   │   └── student/           # MyDashboard, MySubjects, MentorChat, MyReport
│   └── lib/                   # API client, Google OAuth helper, and jsPDF report builder
└── data/                      # Sample CSV/XLSX templates & Google Apps Script webhook
```