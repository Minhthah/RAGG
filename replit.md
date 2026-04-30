# Atlas RAG — Enterprise RAG AI Platform

A Vietnamese-language enterprise RAG (Retrieval-Augmented Generation) platform.
Users upload internal PDF/TXT documents and chat with an AI assistant grounded in
those documents, with real-time WebSocket notifications and a security-ops
flavoured dashboard.

## Default credentials

A default admin is auto-seeded on first boot:

- **username:** `admin`
- **password:** `admin123`

Change this immediately in production.

## Stack

- **Frontend** (`artifacts/rag-platform`): React + Vite + wouter + TanStack Query +
  shadcn/ui + Tailwind + framer-motion + recharts + sonner +
  socket.io-client. Entire UI is in Vietnamese (`vi-VN`).
- **Backend** (`artifacts/api-server`): Express 5 + Socket.IO 4 + Drizzle ORM +
  PostgreSQL + JWT (bcryptjs) + multer + pdf-parse + helmet + express-rate-limit
  + pino. Bundled with esbuild.
- **AI**: Replit's Gemini AI Integration (`@google/genai`, model
  `gemini-2.5-flash`) for chat answering and document summarization.
- **Retrieval**: PostgreSQL `tsvector` full-text search with OR-joined,
  stop-word-filtered query tokens. Falls back to ILIKE if FTS yields nothing.
- **Realtime**: Socket.IO mounted at path `/api/socket.io`. Server emits
  `upload_done` and `security_alert`; client invalidates queries and toasts.
- **API Contract**: OpenAPI-first in `lib/api-spec/openapi.yaml`. Codegen
  produces `@workspace/api-client-react` (React Query hooks) and
  `@workspace/api-zod` (Zod schemas). Run with
  `pnpm --filter @workspace/api-spec run codegen`.

## Routes

Frontend (wouter):
- `/login` — username/password sign-in
- `/dashboard` — stats, activity feed, latency line chart
- `/upload` — drag-and-drop PDF/TXT uploader, document table
- `/chat` — RAG chat with inline citations
- `/logs` — system log viewer with level filter

Backend (Express, mounted under `/api`):
- `GET /healthz`
- `POST /auth/login`, `GET /auth/me`
- `GET /documents`, `POST /documents/upload`, `DELETE /documents/:id`
- `POST /chat`, `GET /chat/history`
- `GET /dashboard/stats`, `GET /dashboard/activity`, `GET /dashboard/query-latency`
- `GET /logs?level=...`

## Database

PostgreSQL provisioned via Replit. Schemas live in `lib/db/src/schema`:
`users`, `documents`, `chunks`, `chat_messages`, `logs`, `activity`. Push the
schema with `pnpm --filter @workspace/db run push`.

## Environment

- `DATABASE_URL` — provided by Replit Postgres
- `SESSION_SECRET` — JWT signing secret
- `AI_INTEGRATIONS_GEMINI_BASE_URL`, `AI_INTEGRATIONS_GEMINI_API_KEY` — Gemini
  AI integration

## Codegen quirk

`lib/api-spec/postcodegen.mjs` runs after Orval to overwrite
`lib/api-zod/src/index.ts` so it only re-exports the generated Zod schemas
(types are inferred via `z.infer`) and avoids duplicate-export errors with
`generated/types/`.
