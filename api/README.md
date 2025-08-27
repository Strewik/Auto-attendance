Auto Attendance API

High-performance Node.js + Express + MongoDB backend for storing sheets and attendance data.

Quick start (no Docker)
- Prerequisites: Node 18+ and a running MongoDB (local or Atlas)
- Install deps: npm install
- Copy env: PowerShell -> Copy-Item .env.example .env (then edit values if needed)
- Run in dev (watch): npm run dev
- Build for production: npm run build
- Start production build: npm start

MongoDB
- Default URI is mongodb://localhost:27017/auto_attendance (see .env)
- Ensure MongoDB is running locally, or set MONGODB_URI to your Atlas connection string

Endpoints
- Base path: /api/v1
- FE compatibility layer: /api/v1/fe (name-based sheets, date-based attendance)
- See routes in src/routes and controllers in src/controllers

Notes
- Normalized schema with indexes for performance
- Bulk upserts for fast attendance updates
- Zod validation, Helmet, CORS, compression, rate limiting
