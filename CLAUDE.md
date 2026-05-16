# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

TAX-AI is a VAT (부가가치세) assistant backend for small business owners. The core pipeline is: receipt image upload → Naver CLOVA OCR → NTS business validation → LLM + RAG deduction analysis → PDF report generation.

**Stack**: NestJS 11 · TypeScript 5.7 · TypeORM 0.3 · PostgreSQL 16 + pgvector · OpenAI GPT-4o · AWS S3 · Naver CLOVA OCR

## Commands

```bash
# Development
npm run start:dev       # Watch mode (hot reload)
npm run build           # Compile to dist/
npm run start:prod      # Run compiled output

# Testing
npm run test            # Run all unit tests
npm run test:watch      # Watch mode
npm run test:e2e        # E2E tests
# Run a single test file:
npx jest src/auth/auth.service.spec.ts

# Code quality
npm run lint            # ESLint with auto-fix
npm run format          # Prettier format

# Docker
docker-compose up -d    # Start app + db (pgvector/pg16) + nginx
```

## Environment Setup

Copy `.env.example` to `.env`. Required variables:
- `DB_*` — PostgreSQL connection (Docker default host: `db`)
- `JWT_SECRET` — min 32 chars
- `OPENAI_API_KEY`, `OPENAI_MODEL` (default: `gpt-4o`), `EMBEDDING_MODEL` (default: `text-embedding-3-small`)
- `NAVER_OCR_API_URL`, `NAVER_OCR_SECRET_KEY`
- `AWS_*` — S3 credentials and bucket
- `NTS_API_KEY` — National Tax Service API
- `ADMIN_API_KEY` — protects `POST /rag/embed`

## Architecture

### Module Structure

All modules follow the NestJS pattern (module → controller → service → entity). Internal-only services (`ocr`, `s3`) have no controller.

| Module | Prefix | Auth | Notes |
|---|---|---|---|
| `auth` | `/auth` | Public (register/login) | JWT issuance, bcrypt |
| `receipts` | `/receipts` | JWT | Orchestrates S3 + OCR on upload |
| `ocr` | — | Internal | Injected by ReceiptsModule only |
| `s3` | — | Internal | Used by receipts + reports |
| `validation` | `/validation` | JWT | Calls NTS API for business number check |
| `rag` | `/rag` | JWT / AdminGuard | pgvector embeddings + cosine search |
| `deduction` | `/deduction` | JWT | LLM + RAG pipeline |
| `insights` | `/insights` | JWT | GPT-4o quarterly summary |
| `reports` | `/reports` | JWT | PDF generation via pdfkit → S3 |

**Not implemented** (entities exist, no service/controller/module): `timeseries` — `Timeseries` and `Prediction` entities are in `src/timeseries/entities/` but the module is missing. `InsightsService` handles `null` gracefully when no prediction data exists.

### Authentication Flow

JWT Bearer token. `JwtStrategy.validate()` returns `JwtUser { userId: string, email: string }` — injected into controllers via `@CurrentUser() user: JwtUser` (decorator at `src/common/decorators/current-user.decorator.ts`). The `userId` is a UUID string (User.id is `@PrimaryGeneratedColumn('uuid')`).

Guard: `@UseGuards(JwtAuthGuard)` — extends `AuthGuard('jwt')` from `src/auth/guards/jwt-auth.guard.ts`.

Admin-only routes use `AdminGuard` (`src/rag/guards/admin.guard.ts`) which checks the `X-Admin-Key` header against `ADMIN_API_KEY`.

### Database

TypeORM `synchronize` is **only enabled** when `NODE_ENV !== 'production'`. Production uses migrations from `dist/migrations/`. The `DataSource` config is in `src/database/data-source.ts` (also used by TypeORM CLI via default export).

**pgvector**: The `law_embeddings.embedding` column is declared as `text` in TypeORM but all INSERT/SELECT uses raw SQL with `$1::vector` casting. Never use the ORM repository for embedding operations — use `DataSource.query()` with cosine distance operator `<=>`. Requires `CREATE EXTENSION IF NOT EXISTS vector` in the DB.

### Key Implementation Details

**Route ordering in DeductionController**: `GET /deduction/user/summary` must be declared before `GET /deduction/:receipt_id`. NestJS matches routes in declaration order — reversing breaks the summary endpoint.

**pdfkit import**: Uses CommonJS require pattern `const PDFDocument = require('pdfkit') as typeof import('pdfkit')` — do not convert to ESM import. Korean font load order: `PDF_FONT_PATH` env → `assets/fonts/NanumGothic.ttf` → Helvetica fallback.

**LLM usage**:
- `DeductionService`: uses system + user message, `response_format: { type: 'json_object' }`
- `InsightsService`: uses single user message only (no system message)
- Both parse JSON from `response.choices[0].message.content`

**Receipt upload pipeline** (`ReceiptsService.uploadReceipt`): S3 upload → CLOVA OCR → save Receipt + Items + OcrResult in one flow.

**RAG search** (`RagService.searchRelevantLaws`): Converts query to OpenAI embedding, then runs raw SQL with pgvector cosine similarity against `law_embeddings`.

### Swagger

Available at `/api` in all environments. Currently minimal config — `DocumentBuilder` with no title/description set.

### Infrastructure

- **Nginx**: Rate limit 30r/s burst 50, `proxy_read_timeout 120s` (for OCR/LLM latency), `client_max_body_size 10m`
- **Docker**: Multi-stage build (`builder` → `production`), DB health-checked before app starts using `pgvector/pgvector:pg16` image
- **multer**: 10MB file limit, accepts `image/jpeg`, `image/png`, `image/heic`
