# Hyperscript Solutions — Custom HRMS

A production-ready, secure, role-based Human Resource Management System (HRMS) built for **Hyperscript Solutions Pvt. Ltd.**

## Technology Stack

- **Frontend:** Next.js 15 App Router, TypeScript, Tailwind CSS v4, shadcn/ui-style Radix primitives, Lucide icons
- **Charts:** Recharts
- **Forms & Validation:** Zod schemas (server-side & client-side)
- **Backend:** Next.js API Routes (RESTful JSON envelope, modular CRM-ready architecture)
- **Database:** MongoDB + Mongoose (14 indexed collections including server-side sessions)
- **Authentication & Security:** Opaque session tokens hashed with HMAC-SHA256 in MongoDB, `HttpOnly` + `SameSite=Lax` cookies, bcrypt (cost 12) password hashing, server-side RBAC, employee data isolation, rate limiting, audit logging
- **Private Document Storage:** Local private vault (`storage/private/` outside `public/`) with temporary HMAC-signed, user-bound download URLs and pluggable cloud S3 config
- **Exports:** Branded PDF Salary Slips (`pdfkit`) & Excel/PDF reports (`exceljs` / `pdfkit`)

## Getting Started

1. Ensure MongoDB is running locally (default: `mongodb://127.0.0.1:27017/hyperscript_hrms`).
2. Copy `.env.example` to `.env.local` and set strong random secrets for production.
3. Install dependencies:
   ```bash
   npm install
   ```
4. Seed development data (optional, idempotent):
   ```bash
   npm run seed
   # or reset cleanly:
   npx tsx scripts/seed.ts --reset
   ```
5. Start development server:
   ```bash
   npm run dev
   ```
6. Open [http://localhost:3000](http://localhost:3000).

## Development Credentials (Seed Data Only)

- **Super Admin:** `admin@hyperscriptsolutions.com` / `Admin@12345`
- **Employee (Rahul Sharma, HS-0001):** `rahul.sharma@hyperscriptsolutions.com` / `Employee@123`

## Verification Scripts

- Payroll engine tests (exact formula, short-leave allowance, double-deduction guard, PF/OT/fixed-30):
  ```bash
  npm run verify:payroll
  ```
- Live RBAC, employee data isolation, signed private document URL, PDF slip & CRM API security tests:
  ```bash
  npm run verify:security
  ```
- TypeScript check & production build:
  ```bash
  npm run typecheck && npm run build
  ```

## CRM Integration API

A dedicated non-sensitive directory endpoint is exposed for future Hyperscript Solutions CRM integration:

- `GET /api/integration/employees`
- `GET /api/integration/employees?employeeCode=HS-0001`
- Header: `x-api-key: <INTEGRATION_API_KEY>` (or authenticated Super Admin session)
- Never exposes salaries, bank details, or private employee documents.
