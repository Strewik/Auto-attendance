# Auto Attendance – Fullstack Project Index

This repository contains a TypeScript Express API (MongoDB) and a React + Vite frontend for managing attendance sheets.

## Repository structure
- api/ — TypeScript, Express, MongoDB backend
- frontend/ — React + Vite frontend (with a dev proxy to the API)

## Backend (api)
- Entry: src/server.ts boots the app after connecting to MongoDB and sets up graceful shutdown.
- App factory: src/app.ts configures middleware and mounts routes under /api/v1.
- Health check: GET /health
- Rate limit: Applied to all /api/v1 routes.

### Server boot
- Connects to MongoDB using MONGODB_URI (default mongodb://localhost:27017/auto_attendance)
- Starts HTTP server on PORT (default 4000)
- Pino logging with level from LOG_LEVEL (default debug in development else info)
- Graceful shutdown on SIGTERM/SIGINT

### Middleware (src/app.ts)
- pino-http request logging
- helmet security headers
- cors (origin from CORS_ORIGIN, "*" allows all)
- compression
- Body parsers: JSON (1mb) and URL-encoded
- ETag: strong; x-powered-by disabled; trust proxy set to loopback/linklocal/uniquelocal
- apiRateLimiter on /api/v1
- notFound and errorHandler

### Environment variables (api/src/config/env.ts)
- NODE_ENV: default "development"
- PORT: default 4000
- MONGODB_URI: default mongodb://localhost:27017/auto_attendance
- CORS_ORIGIN: default "*"
- RATE_LIMIT_WINDOW_MS: default 60000
- RATE_LIMIT_MAX: default 1000
- LOG_LEVEL: default debug (dev) or info (prod)

### Scripts (api/package.json)
- dev: tsx watch src/server.ts
- build: tsc -p tsconfig.json
- start: node dist/server.js
- typecheck: tsc -p tsconfig.json --noEmit

### API base path
- All API routes are mounted under /api/v1
- A convenience FE namespace is mounted under /api/v1/fe

### Endpoints

Groups (/api/v1/groups)
- POST   /           → groups.controller.create
- GET    /           → groups.controller.list
- GET    /:id        → groups.controller.get
- PATCH  /:id        → groups.controller.update
- DELETE /:id        → groups.controller.remove

Members (/api/v1/members)
- POST   /           → members.controller.create
- GET    /           → members.controller.list
- GET    /:id        → members.controller.get
- PATCH  /:id        → members.controller.update
- DELETE /:id        → members.controller.remove

Sheets (/api/v1/sheets)
- POST   /                     → sheets.controller.create
- GET    /                     → sheets.controller.list
- GET    /:id                  → sheets.controller.get
- PATCH  /:id                  → sheets.controller.update
- DELETE /:id                  → sheets.controller.remove
- GET    /:id/attendance       → sheets.controller.getAttendance
- PUT    /:id/attendance       → sheets.controller.bulkUpsertAttendance
- PATCH  /:sheetId/attendance/:memberId → sheets.controller.patchAttendance
- GET    /:id/export.csv       → sheets.controller.exportCsv

Frontend convenience (/api/v1/fe)
- POST   /sheets                                → frontend.controller.create
- GET    /sheets/:name                          → frontend.controller.get
- DELETE /sheets/:name                          → frontend.controller.remove
- PUT    /sheets/:name/dates/:date/attendance   → frontend.controller.putDayAttendance
- DELETE /sheets/:name/dates/:date/attendance   → frontend.controller.clearDay (query: moduleId optional)
- PATCH  /sheets/:name/dates/:date/special      → frontend.controller.setSpecial
- PATCH  /sheets/:name/dates/:date/students/:studentId → frontend.controller.patchStudent
- PATCH  /sheets/:name/modules                  → frontend.controller.updateModules

Validation
- All routes use zod schemas via middleware/validate and are wrapped with middleware/asyncHandler.

## Frontend (frontend)
- Tooling: Vite + React + react-router-dom + Tailwind (merge utilities)
- Dev proxy: vite.config.js proxies /api → http://localhost:4000

### Routes (src/App.jsx)
- /                    → Dashboard
- /create              → CreateSheet
- /sheet/:sheetName    → AttendanceSheet

### Key components and modules
- src/components/Navbar.jsx — top navigation
- src/components/ui/Button.jsx, Card.jsx, Input.jsx — UI primitives
- src/pages/Dashboard.jsx — list of sheets + actions
- src/pages/CreateSheet.jsx — create a sheet from Excel and add modules
- src/pages/AttendanceSheet.jsx — manage attendance, CSV import, special days, module management, export
- src/stores/attendanceStore.js — Zustand store; integrates with backend via src/lib/api.js
- src/lib/api.js — calls /api/v1/fe endpoints

### Scripts (frontend/package.json)
- dev: vite
- build: vite build
- lint: eslint for js/jsx
- preview: vite preview

## Development workflow

Prerequisites
- Node.js >= 18
- MongoDB running locally (or provide MONGODB_URI)

Environment
- Create api/.env (optional; defaults are sensible):
  - MONGODB_URI=mongodb://localhost:27017/auto_attendance
  - PORT=4000
  - CORS_ORIGIN=http://localhost:5173
  - RATE_LIMIT_WINDOW_MS=60000
  - RATE_LIMIT_MAX=1000
  - LOG_LEVEL=debug

Run (two terminals)
1) Backend
   - cd api
   - npm install
   - npm run dev
2) Frontend
   - cd frontend
   - npm install
   - npm run dev

Build
- Backend: cd api && npm run build (then npm start)
- Frontend: cd frontend && npm run build (then npm run preview)

Notes
- Health check: GET http://localhost:4000/health
- API base URL: http://localhost:4000/api/v1 (proxied by Vite during dev)
- Swagger UI: http://localhost:4000/docs (raw spec at /docs.json)
- CSV export available at /api/v1/sheets/:id/export.csv
