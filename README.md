# Smart Canteen (Node.js + Express + MySQL)

This project now uses a full backend with:
- Node.js + Express API
- MySQL database (auto-init + seed)
- JWT authentication
- Role-based flows for student/faculty, vendor, and admin

## 1) Setup

1. Install dependencies:
   - `npm install`
2. Copy env file:
   - `copy .env.example .env`
3. Update `.env` with your MySQL credentials.
4. Make sure MySQL server is running on the configured host/port.
5. Start app:
   - `npm start`

Backend starts on `http://localhost:4000` by default and serves the frontend pages directly.

## Quick Start Script (Windows PowerShell)

- Start local portable MySQL + app:
  - `powershell -ExecutionPolicy Bypass -File .\\scripts\\start-dev.ps1`

## 2) Default seeded users

- Student: `student1` / `1234`
- Faculty: `faculty1` / `1234`
- Vendor: `vendor1` / `1234`
- Admin: `admin1` / `1234`

## 3) Main API groups

- `/api/auth/*` auth + profile
- `/api/menu`, `/api/cart/*`, `/api/orders/*`, `/api/wallet/add`, `/api/reviews/*`, `/api/votes/*`
- `/api/vendor/*` vendor dashboard/orders/menu/inventory
- `/api/admin/*` admin dashboard + policy

## 4) Database schema

- SQL schema file: `database/schema.sql`
- Runtime init + seed logic: `src/db/initDatabase.js`

## 5) Frontend integration

Pages now use shared API client:
- `js/api-client.js`

And page-level controllers (examples):
- `js/auth-page.js`
- `js/home-page.js`
- `js/menu-page.js`
- `js/cart-page.js`
- `js/payment-page.js`
- `js/review-page.js`
- `js/vendor-*.js`
- `js/admin-*.js`
