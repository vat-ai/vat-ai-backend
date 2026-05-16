# TAX-AI Backend — 프로젝트 현황 문서

> 작성일: 2026-05-16  
> 현재 브랜치: main  
> 스택: NestJS 11 · TypeORM 0.3 · PostgreSQL 16 (pgvector) · OpenAI GPT-4o · AWS S3

---

## 목차

1. [프로젝트 개요](#1-프로젝트-개요)
2. [디렉터리 구조](#2-디렉터리-구조)
3. [의존성](#3-의존성)
4. [환경 변수](#4-환경-변수)
5. [데이터베이스 엔티티](#5-데이터베이스-엔티티)
6. [모듈별 상세 명세](#6-모듈별-상세-명세)
   - [6.1 Auth](#61-auth-module)
   - [6.2 Receipts](#62-receipts-module)
   - [6.3 OCR (내부 서비스)](#63-ocr-module-내부-서비스)
   - [6.4 S3 (내부 서비스)](#64-s3-module-내부-서비스)
   - [6.5 Validation](#65-validation-module)
   - [6.6 RAG](#66-rag-module)
   - [6.7 Deduction](#67-deduction-module)
   - [6.8 Insights](#68-insights-module)
   - [6.9 Reports](#69-reports-module)
7. [전체 API 엔드포인트 요약](#7-전체-api-엔드포인트-요약)
8. [공통 컴포넌트](#8-공통-컴포넌트)
9. [인증 흐름](#9-인증-흐름)
10. [인프라 구성](#10-인프라-구성)
11. [미구현 항목](#11-미구현-항목)

---

## 1. 프로젝트 개요

소상공인을 위한 부가가치세(VAT) AI 세무 보조 백엔드 서비스.  
영수증 이미지 업로드 → OCR → 매입세액공제 판단 (LLM + RAG) → 신고서 생성(PDF) 파이프라인을 제공한다.

| 항목 | 값 |
|---|---|
| 프레임워크 | NestJS 11 |
| 언어 | TypeScript 5.7 |
| ORM | TypeORM 0.3 |
| 데이터베이스 | PostgreSQL 16 + pgvector |
| LLM | OpenAI GPT-4o (`gpt-4o`) |
| 임베딩 | OpenAI `text-embedding-3-small` (1536차원) |
| OCR | Naver CLOVA OCR (Custom API) |
| 파일 스토리지 | AWS S3 |
| 인증 | JWT (Bearer Token) + bcrypt |
| PDF 생성 | pdfkit (CommonJS) |
| 컨테이너 | Docker multi-stage build + Docker Compose |
| 리버스 프록시 | Nginx (rate limiting, 120s timeout) |

### Worked with Claude Code under tasks

```
- Install required dependencies (TypeORM, JWT, AWS SDK, OpenAI, etc.)
- Create database entities (User, Receipt, Item, OcrResult, Validation, Deduction, Timeseries, Prediction, Insight, Report, LawEmbedding)
- Set up TypeORM configuration with PostgreSQL
- Implement auth module (JWT authentication)
- Implement S3 service for image upload
- Implement OCR service (Naver CLOVA)
- Implement receipts module (CRUD + OCR integration)
- Implement validation module (National Tax Service API)
- Implement RAG module (pgvector + OpenAI embeddings)
- Implement deduction module (LLM + RAG)
- Implement timeseries module (prediction + anomaly detection)
- Implement insights module (AI insights)
- Implement reports module (PDF generation)
- Create Docker configuration
- Create environment template (.env.example)
```

---

## 2. 디렉터리 구조

```
vat-ai-backend/
├── src/
│   ├── app.module.ts
│   ├── main.ts
│   ├── database/
│   │   └── data-source.ts
│   ├── common/
│   │   └── decorators/
│   │       └── current-user.decorator.ts
│   ├── users/
│   │   └── entities/user.entity.ts
│   ├── auth/
│   │   ├── auth.controller.ts
│   │   ├── auth.module.ts
│   │   ├── auth.service.ts
│   │   ├── dto/auth.dto.ts
│   │   ├── dto/payload.dto.ts
│   │   ├── guards/jwt-auth.guard.ts
│   │   ├── jwt-user.interface.ts
│   │   └── strategies/jwt.strategy.ts
│   ├── s3/
│   │   ├── s3.module.ts
│   │   └── s3.service.ts
│   ├── ocr/
│   │   ├── ocr.module.ts
│   │   ├── ocr.service.ts
│   │   ├── dto/ocr-result.dto.ts
│   │   └── entities/ocr-result.entity.ts
│   ├── receipts/
│   │   ├── receipts.controller.ts
│   │   ├── receipts.module.ts
│   │   ├── receipts.service.ts
│   │   ├── dto/receipt.dto.ts
│   │   └── entities/
│   │       ├── receipt.entity.ts
│   │       └── item.entity.ts
│   ├── validation/
│   │   ├── validation.controller.ts
│   │   ├── validation.module.ts
│   │   ├── validation.service.ts
│   │   ├── dto/validation.dto.ts
│   │   └── entities/validation.entity.ts
│   ├── rag/
│   │   ├── rag.controller.ts
│   │   ├── rag.module.ts
│   │   ├── rag.service.ts
│   │   ├── dto/rag-query.dto.ts
│   │   ├── entities/law-embedding.entity.ts
│   │   └── guards/admin.guard.ts
│   ├── deduction/
│   │   ├── deduction.controller.ts
│   │   ├── deduction.module.ts
│   │   ├── deduction.service.ts
│   │   └── entities/deduction.entity.ts
│   ├── timeseries/
│   │   └── entities/
│   │       ├── timeseries.entity.ts
│   │       └── prediction.entity.ts
│   ├── insights/
│   │   ├── insights.controller.ts
│   │   ├── insights.module.ts
│   │   ├── insights.service.ts
│   │   └── entities/insight.entity.ts
│   └── reports/
│       ├── reports.controller.ts
│       ├── reports.module.ts
│       ├── reports.service.ts
│       ├── dto/report.dto.ts
│       └── entities/report.entity.ts
├── Dockerfile
├── docker-compose.yml
├── nginx.conf
├── .dockerignore
├── .env.example
├── package.json
└── tsconfig.json
```

---

## 3. 의존성

### Runtime dependencies

| 패키지 | 버전 | 용도 |
|---|---|---|
| `@nestjs/common` | ^11 | NestJS 핵심 |
| `@nestjs/config` | ^4 | 환경 변수 (`ConfigModule`) |
| `@nestjs/jwt` | ^11 | JWT 서명/검증 |
| `@nestjs/passport` | ^11 | Passport 통합 |
| `@nestjs/swagger` | ^11 | Swagger UI (`/api`) |
| `@nestjs/typeorm` | ^11 | TypeORM 통합 |
| `@aws-sdk/client-s3` | ^3 | S3 업로드 |
| `openai` | ^6 | GPT-4o 채팅 완성 + 임베딩 |
| `passport-jwt` | ^4 | JWT 전략 |
| `bcrypt` | ^6 | 비밀번호 해시 |
| `pdfkit` | ^0.18 | PDF 생성 (CommonJS) |
| `typeorm` | ^0.3 | ORM |
| `pg` | ^8 | PostgreSQL 드라이버 |
| `axios` | ^1 | OCR·NTS HTTP 클라이언트 |
| `multer` | ^2 | 파일 업로드 미들웨어 |
| `uuid` | ^14 | S3 키 생성 |
| `class-validator` | ^0.15 | DTO 유효성 검사 |
| `class-transformer` | ^0.5 | DTO 변환 |

### DevDependencies (빌드 시에만 필요)

`@nestjs/cli`, `typescript`, `ts-jest`, `jest`, `supertest`, `eslint`, `prettier`

---

## 4. 환경 변수

`.env.example` 파일을 복사하여 `.env`로 사용한다. (`.env`는 Git에 커밋하지 않는다)

| 변수명 | 기본값(예시) | 설명 |
|---|---|---|
| `PORT` | `3000` | 앱 포트 |
| `NODE_ENV` | `production` | `development` \| `production` \| `test` |
| `DB_HOST` | `db` | PostgreSQL 호스트 (Docker: `db`, 외부: 호스트명) |
| `DB_PORT` | `5432` | PostgreSQL 포트 |
| `DB_USER` | `taxai_user` | DB 사용자 |
| `DB_PASS` | *(필수)* | DB 비밀번호 |
| `DB_NAME` | `taxai` | DB 이름 |
| `AWS_REGION` | `ap-northeast-2` | S3 리전 |
| `AWS_ACCESS_KEY_ID` | *(필수)* | IAM 액세스 키 |
| `AWS_SECRET_ACCESS_KEY` | *(필수)* | IAM 시크릿 키 |
| `AWS_S3_BUCKET` | `taxai-receipts` | S3 버킷명 |
| `NAVER_OCR_API_URL` | *(필수)* | CLOVA OCR Custom API URL |
| `NAVER_OCR_SECRET_KEY` | *(필수)* | CLOVA OCR 시크릿 키 |
| `OPENAI_API_KEY` | *(필수)* | OpenAI API 키 |
| `OPENAI_MODEL` | `gpt-4o` | 채팅 완성 모델 |
| `EMBEDDING_MODEL` | `text-embedding-3-small` | 임베딩 모델 |
| `NTS_API_KEY` | *(필수)* | 국세청 공공데이터 API 키 |
| `NTS_API_URL` | `https://api.odcloud.kr/api/nts-businessman/v1` | 국세청 API Base URL |
| `JWT_SECRET` | *(필수, 32자 이상)* | JWT 서명 키 |
| `JWT_EXPIRES_IN` | `7d` | JWT 만료 시간 |
| `PDF_FONT_PATH` | *(선택)* | 한글 폰트 경로 (없으면 `assets/fonts/NanumGothic.ttf` → Helvetica 폴백) |
| `ADMIN_API_KEY` | *(선택)* | RAG `POST /rag/embed` 보호용 관리자 키 |

---

## 5. 데이터베이스 엔티티

TypeORM `synchronize`는 `NODE_ENV !== 'production'`일 때만 활성화된다.  
프로덕션에서는 마이그레이션(`dist/migrations/`)을 통해 스키마를 관리한다.

### 5.1 `users` 테이블

```typescript
@Entity('users')
class User {
  @PrimaryGeneratedColumn('uuid')     id: string;            // UUID v4
  @Column({ unique: true })           email: string;
  @Column()                           password: string;       // bcrypt 해시
  @Column({ nullable: true })         store_name: string;
  @Column({ nullable: true })         business_number: string;
  @CreateDateColumn()                 created_at: Date;
}
```

### 5.2 `receipts` 테이블

```typescript
@Entity('receipts')
class Receipt {
  @PrimaryGeneratedColumn()              id: number;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })       user: User;
  @Column()                              user_id: string;         // FK → users (UUID)
  @Column({ nullable: true })            store_name: string;
  @Column({ nullable: true })            business_number: string;
  @Column({ type: 'date', nullable: true }) transaction_date: Date;
  @Column({ type: 'float', nullable: true }) total_amount: number;  // 공급가액
  @Column({ type: 'float', nullable: true }) vat_amount: number;
  @Column({ nullable: true })            s3_image_url: string;
  @Column({ type: 'text', nullable: true }) raw_text: string;
  @Column({ nullable: true })            purchase_purpose: string;
  @OneToMany(() => Item, ...)            items: Item[];
  @OneToMany(() => OcrResult, ...)       ocr_results: OcrResult[];
  @OneToMany(() => Validation, ...)      validations: Validation[];
  @OneToMany(() => Deduction, ...)       deductions: Deduction[];
  @CreateDateColumn()                    created_at: Date;
}
```

### 5.3 `items` 테이블

```typescript
@Entity('items')
class Item {
  @PrimaryGeneratedColumn()     id: number;
  @ManyToOne(() => Receipt)
  @JoinColumn({ name: 'receipt_id' }) receipt: Receipt;
  @Column()                     receipt_id: number;   // FK → receipts
  @Column()                     item_name: string;
  @Column({ type: 'float' })    price: number;
  @Column({ type: 'int', default: 1 }) quantity: number;
}
```

### 5.4 `ocr_results` 테이블

```typescript
@Entity('ocr_results')
class OcrResult {
  @PrimaryGeneratedColumn()              id: number;
  @OneToOne(() => Receipt)
  @JoinColumn({ name: 'receipt_id' })    receipt: Receipt;
  @Column()                              receipt_id: number;   // FK → receipts (unique)
  @Column({ type: 'jsonb' })             extracted_json: object;
  @Column({ type: 'float', default: 0 }) confidence_score: number;
  @Column({ default: false })            is_user_confirmed: boolean;
  @Column({ nullable: true })            confirmed_at: Date;
  @CreateDateColumn()                    created_at: Date;
}
```

### 5.5 `validations` 테이블

```typescript
@Entity('validations')
class Validation {
  @PrimaryGeneratedColumn()          id: number;
  @ManyToOne(() => Receipt)
  @JoinColumn({ name: 'receipt_id' }) receipt: Receipt;
  @Column()                          receipt_id: number;   // FK → receipts
  @Column()                          is_valid: boolean;
  @Column({ nullable: true })        status: string;       // 국세청 사업자 상태
  @Column({ type: 'text', nullable: true }) api_response: string; // JSON 직렬화
  @CreateDateColumn()                created_at: Date;
}
```

### 5.6 `deductions` 테이블

```typescript
@Entity('deductions')
class Deduction {
  @PrimaryGeneratedColumn()              id: number;
  @ManyToOne(() => Receipt)
  @JoinColumn({ name: 'receipt_id' })    receipt: Receipt;
  @Column()                              receipt_id: number;   // FK → receipts
  @Column()                              is_deductible: boolean;
  @Column({ type: 'text', nullable: true }) reason: string;
  @Column({ nullable: true })            related_law: string;
  @Column({ type: 'float', default: 0 }) confidence_score: number;  // 0~1
  @Column({ type: 'float', nullable: true }) applicable_rate: number;
  @Column({ type: 'float', nullable: true }) deductible_amount: number;
  @CreateDateColumn()                    created_at: Date;
}
```

### 5.7 `timeseries` 테이블 *(엔티티만 존재, 서비스 미구현)*

```typescript
@Entity('timeseries')
class Timeseries {
  @PrimaryGeneratedColumn()     id: number;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' }) user: User;
  @Column()                     user_id: string;     // FK → users (UUID)
  @Column({ type: 'date' })     date: Date;
  @Column({ type: 'float' })    total_sales: number;
  @Column({ type: 'float' })    total_vat: number;
}
```

### 5.8 `predictions` 테이블 *(엔티티만 존재, 서비스 미구현)*

```typescript
@Entity('predictions')
class Prediction {
  @PrimaryGeneratedColumn()     id: number;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' }) user: User;
  @Column()                     user_id: string;        // FK → users (UUID)
  @Column({ type: 'date' })     forecast_date: Date;
  @Column({ type: 'float' })    predicted_tax: number;
  @Column({ default: false })   anomaly_detected: boolean;
  @CreateDateColumn()           created_at: Date;
}
```

### 5.9 `insights` 테이블

```typescript
@Entity('insights')
class Insight {
  @PrimaryGeneratedColumn()              id: number;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })       user: User;
  @Column()                              user_id: string;       // FK → users (UUID)
  @ManyToOne(() => Prediction, { nullable: true })
  @JoinColumn({ name: 'prediction_id' }) prediction: Prediction;
  @Column({ nullable: true })            prediction_id: number; // FK → predictions (nullable)
  @ManyToOne(() => Deduction, { nullable: true })
  @JoinColumn({ name: 'deduction_id' })  deduction: Deduction;
  @Column({ nullable: true })            deduction_id: number;  // FK → deductions (nullable)
  @Column({ type: 'text' })             summary: string;
  @Column({ nullable: true })            risk_level: string;    // 'low' | 'medium' | 'high'
  @Column({ type: 'jsonb', nullable: true }) action_items: string[];
  @CreateDateColumn()                    created_at: Date;
}
```

### 5.10 `reports` 테이블

```typescript
export interface SupplierGroup {
  business_number: string;
  store_name: string;
  total_supply_amount: number;
  total_vat: number;
}

@Entity('reports')
class Report {
  @PrimaryGeneratedColumn()              id: number;
  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })       user: User;
  @Column()                              user_id: string;         // FK → users (UUID)
  @Column({ type: 'date' })             period_start: Date;
  @Column({ type: 'date' })             period_end: Date;
  @Column({ default: 'general' })        report_type: string;    // 'general' | 'simplified'
  @Column({ default: false })            is_user_confirmed: boolean;
  @Column({ nullable: true })            confirmed_at: Date;
  @Column({ type: 'float' })            total_output_tax: number;
  @Column({ type: 'float' })            total_input_tax: number;
  @Column({ type: 'float' })            final_tax: number;       // output - input
  @Column({ type: 'jsonb', nullable: true }) grouped_suppliers: SupplierGroup[];
  @Column({ nullable: true })            pdf_url: string;        // S3 URL
  @CreateDateColumn()                    created_at: Date;
}
```

### 5.11 `law_embeddings` 테이블

```typescript
@Entity('law_embeddings')
class LawEmbedding {
  @PrimaryGeneratedColumn()            id: number;
  @Column()                            source: string;    // 법령명 (예: '부가가치세법')
  @Column({ type: 'text' })           content: string;   // 조문 내용
  @Column({ type: 'text', nullable: true }) article: string; // 조문번호
  @Column({ type: 'text' })           embedding: string; // pgvector 문자열 저장
  @CreateDateColumn()                  created_at: Date;
}
```

> **참고**: `embedding` 컬럼은 TypeORM에서 `text`로 선언되어 있으나, 실제 INSERT/SELECT는 raw SQL로 `$1::vector` 캐스팅을 사용한다. pgvector 확장이 DB에 설치되어 있어야 한다.

---

## 6. 모듈별 상세 명세

### 6.1 Auth Module

**경로**: `src/auth/`  
**컨트롤러 prefix**: `/auth`

#### DTOs / Interfaces

```typescript
class RegisterDto {
  @IsEmail()        email: string;
  @IsString()
  @MinLength(6)     password: string;
  @IsOptional()
  @IsString()       store_name?: string;
  @IsOptional()
  @IsString()       business_number?: string;
}

class LoginDto {
  @IsEmail()    email: string;
  @IsString()   password: string;
}

// JWT 페이로드 (토큰 내부 클레임) — src/auth/dto/payload.dto.ts
class Payload {
  sub: string;    // User.id (UUID)
  email: string;
}

// 모든 컨트롤러에서 공유하는 사용자 타입 — src/auth/jwt-user.interface.ts
interface JwtUser {
  userId: string;  // User.id (UUID)
  email: string;
}
```

#### 서비스 메서드

| 메서드 | 설명 |
|---|---|
| `register(dto)` | 이메일 중복 체크 → bcrypt(rounds=10) 해시 → 저장 → JWT 발급 |
| `login(dto)` | 이메일 조회 → bcrypt 비교 → JWT 발급 |
| `getProfile(userId)` | 사용자 정보 반환 (비밀번호 제외) |

#### JWT 전략 (`JwtStrategy`)

- Bearer Token 추출 (`ExtractJwt.fromAuthHeaderAsBearerToken`)
- 토큰 Payload 타입: `Payload { sub: string, email: string }` — `sub`는 `User.id` (UUID 문자열)
- `validate(payload)`: DB에서 사용자 조회 후 `{ userId: user.id, email: user.email }` 반환 → `req.user`에 주입
- 모든 컨트롤러에서 `@CurrentUser() user: JwtUser`로 사용자 정보 주입 (`JwtUser` = `{ userId: string, email: string }`)

#### API 엔드포인트

| Method | Path | Auth | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/auth/register` | 없음 | `RegisterDto` | `{ access_token, user: { id, email, store_name, business_number } }` |
| `POST` | `/auth/login` | 없음 | `LoginDto` | `{ access_token, user: { id, email, store_name, business_number } }` |
| `GET` | `/auth/me` | JWT | - | `{ id, email, store_name, business_number, created_at }` |

---

### 6.2 Receipts Module

**경로**: `src/receipts/`  
**컨트롤러 prefix**: `/receipts`  
**모든 엔드포인트**: `JwtAuthGuard` 적용

#### DTOs

```typescript
class ConfirmReceiptDto {
  confirmed: boolean;
  corrections?: {
    store_name?: string;
    total_amount?: number;
    items?: Array<{ item_name: string; price: number; quantity: number }>;
  };
}
```

#### 서비스 메서드

| 메서드 | 설명 |
|---|---|
| `uploadReceipt(userId, file, purchasePurpose?)` | S3 업로드 → CLOVA OCR → Receipt/Item/OcrResult 저장 |
| `getUserReceipts(userId)` | 사용자 영수증 목록 (items, ocr_results 포함) |
| `getReceiptById(receiptId, userId)` | 영수증 상세 (items, ocr_results, validations, deductions 포함) |
| `confirmReceipt(receiptId, userId, dto)` | OCR 결과 수정 확정 (items 교체 가능), OcrResult.is_user_confirmed 갱신 |
| `deleteReceipt(receiptId, userId)` | items → receipt 순서로 삭제 |

#### API 엔드포인트

| Method | Path | Auth | Request | Response |
|---|---|---|---|---|
| `POST` | `/receipts/upload` | JWT | `multipart/form-data` (field: `file`, optional: `purchase_purpose`) | `{ receipt_id, s3_url, ocr_result, is_user_confirmed }` |
| `GET` | `/receipts` | JWT | - | `Receipt[]` (items, ocr_result 포함) |
| `GET` | `/receipts/:id` | JWT | - | `Receipt` (items, ocr_result, validations, deductions 포함) |
| `PATCH` | `/receipts/:id/confirm` | JWT | `ConfirmReceiptDto` | `{ receipt_id, confirmed, message }` |
| `DELETE` | `/receipts/:id` | JWT | - | `{ message }` |

---

### 6.3 OCR Module (내부 서비스)

**경로**: `src/ocr/`  
**외부 엔드포인트 없음** — `ReceiptsModule`에서 직접 주입하여 사용

#### `OcrExtractedData` (DTO)

```typescript
class OcrExtractedData {
  store_name: string;
  business_number: string;
  transaction_date: string;   // 'YYYY-MM-DD' 형식 예상
  total_amount: number;
  vat_amount: number;
  items: Array<{ item_name: string; price: number; quantity: number }>;
  confidence_score: number;   // 0~1 (필드 평균 inferConfidence)
  raw_text: string;
}
```

#### `OcrService.processReceipt(imageBuffer, mimeType)`

1. 이미지를 Base64 인코딩
2. CLOVA OCR Custom API에 POST (헤더: `X-OCR-SECRET`)
3. 응답 fields에서 `상호명`, `사업자등록번호`, `작성일자`, `공급가액`, `세액`, `품목` 추출
4. `OcrExtractedData` 반환

지원 MIME 타입: `image/jpeg`, `image/png`, `image/heic`

---

### 6.4 S3 Module (내부 서비스)

**경로**: `src/s3/`  
**외부 엔드포인트 없음** — `ReceiptsModule`, `ReportsModule`에서 주입하여 사용

#### `S3Service` 메서드

| 메서드 | 설명 | S3 키 패턴 |
|---|---|---|
| `uploadReceiptImage(buffer, contentType)` | 영수증 이미지 업로드 | `receipts/{uuid}.{ext}` |
| `uploadReportPdf(buffer, reportId)` | 신고서 PDF 업로드 | `reports/report_{id}.pdf` |
| `upload(buffer, key, contentType)` | 내부 공통 업로드 | 지정 키 |

반환: `https://{bucket}.s3.{region}.amazonaws.com/{key}`

---

### 6.5 Validation Module

**경로**: `src/validation/`  
**컨트롤러 prefix**: `/validation`  
**모든 엔드포인트**: `JwtAuthGuard` 적용

#### DTO

```typescript
class ValidateBusinessDto {
  @IsString()   business_number: string;   // 하이픈 포함/제외 모두 허용
}
```

#### 서비스 메서드

| 메서드 | 설명 |
|---|---|
| `validateBusiness(dto)` | 국세청 API POST `/status` 호출 → 사업자 상태 반환 |
| `validateReceiptBusiness(receiptId, userId)` | 영수증의 business_number로 검증 → Validation 레코드 upsert |
| `getValidationByReceipt(receiptId, userId)` | 저장된 검증 결과 조회 |

국세청 API 응답 필드: `b_stt_cd === '01'`이면 `is_valid = true` (계속사업자)

#### API 엔드포인트

| Method | Path | Auth | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/validation/business` | JWT | `ValidateBusinessDto` | `{ is_valid, status, tax_type, business_number }` |
| `POST` | `/validation/receipt/:receipt_id` | JWT | - | `{ is_valid, status, tax_type, business_number }` |
| `GET` | `/validation/receipt/:receipt_id` | JWT | - | `{ id, receipt_id, is_valid, status, api_response, created_at }` |

---

### 6.6 RAG Module

**경로**: `src/rag/`  
**컨트롤러 prefix**: `/rag`

#### DTOs

```typescript
class EmbedLawDocumentDto {
  @IsString()             content: string;
  @IsString()             source: string;    // 법령명
  @IsString() @IsOptional() article?: string;  // 조문번호
}

class SearchRagDto {
  @IsString()   query: string;
  @IsOptional()
  @IsInt() @Min(1) @Max(20) top_k?: number;  // 기본값: 5
}
```

#### 서비스 메서드

| 메서드 | 설명 |
|---|---|
| `embedLawDocument(content, source, article)` | OpenAI 임베딩 생성 → `law_embeddings` INSERT (raw SQL + `::vector` 캐스팅) |
| `searchRelevantLaws(query, topK)` | 쿼리 임베딩 → pgvector 코사인 유사도 (`<=>`) 검색 |

#### API 엔드포인트

| Method | Path | Auth | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/rag/embed` | `AdminGuard` (`X-Admin-Key` 헤더) | `EmbedLawDocumentDto` | `{ message: '법령 임베딩이 저장되었습니다.' }` |
| `POST` | `/rag/search` | JWT | `SearchRagDto` | `LawEmbedding[]` (상위 `top_k`개, distance 오름차순) |

> **AdminGuard**: `X-Admin-Key` 요청 헤더값이 `ADMIN_API_KEY` 환경 변수와 일치해야 통과한다.

---

### 6.7 Deduction Module

**경로**: `src/deduction/`  
**컨트롤러 prefix**: `/deduction`  
**모든 엔드포인트**: `JwtAuthGuard` 적용  
**`CurrentUser` 데코레이터** 사용 → `JwtUser { userId: string, email: string }`

#### 서비스 메서드

| 메서드 | 설명 |
|---|---|
| `analyzeDeduction(receiptId, userId)` | 영수증 조회 → 검증 결과 조회 → RAG 검색 → GPT-4o LLM 판단 → Deduction upsert |
| `getDeductionByReceiptId(receiptId, userId)` | 저장된 공제 판단 결과 조회 |
| `getUserDeductionSummary(userId)` | 사용자 전체 공제 집계 통계 |

#### LLM 프롬프트 구조 (analyzeDeduction)

- System: 부가가치세 전문 세무 AI, JSON 응답 강제
- User: 영수증 정보 + 사업자 검증 결과 + RAG로 검색한 관련 세법 조문
- `response_format: { type: 'json_object' }`

#### LLM 응답 구조 (`LlmDeductionResult`)

```typescript
interface LlmDeductionResult {
  is_deductible: boolean;
  confidence_score: number;   // 0~1
  reason: string;             // 한국어 판단 근거
  related_law: string;        // 관련 법령 조문명
  applicable_rate: number | null;
  deductible_amount: number;
}
```

#### API 엔드포인트

| Method | Path | Auth | Response |
|---|---|---|---|
| `POST` | `/deduction/analyze/:receipt_id` | JWT | `{ receipt_id, is_deductible, confidence_score, reason, related_law, applicable_rate, deductible_amount }` |
| `GET` | `/deduction/user/summary` | JWT | `{ total_receipts, deductible_count, non_deductible_count, pending_count, total_deductible_amount, total_vat_amount }` |
| `GET` | `/deduction/:receipt_id` | JWT | `{ receipt_id, is_deductible, confidence_score, reason, related_law, applicable_rate, deductible_amount, created_at }` |

> **라우트 순서 주의**: `GET /deduction/user/summary`가 `GET /deduction/:receipt_id` 보다 먼저 선언되어 있다. NestJS는 선언 순서대로 매칭하므로 순서가 바뀌면 `user/summary`가 `:receipt_id`에 캡처된다.

---

### 6.8 Insights Module

**경로**: `src/insights/`  
**컨트롤러 prefix**: `/insights`  
**모든 엔드포인트**: `JwtAuthGuard` 적용  
**`CurrentUser` 데코레이터** 사용

#### 서비스 메서드

| 메서드 | 설명 |
|---|---|
| `generateInsight(userId)` | 이번 분기 영수증·공제 집계 + 최근 예측 → GPT-4o 인사이트 생성 → 저장 |
| `getLatestInsight(userId)` | 최신 인사이트 조회 (없으면 404) |

#### 분기 계산 로직

- `getQuarterStart(date)`: `Math.floor(month / 3) * 3` → 분기 첫 달 1일
- `getNextFilingDeadline(date)`: 부가세 신고 기한 (1분기→4/25, 2분기→7/25, 3분기→10/25, 4분기→다음해 1/25)

#### LLM 프롬프트 구조 (generateInsight)

- **단일 user 메시지만 사용** (system 메시지 없음) — DeductionService와 다름
- 프롬프트에 포함: 이번 분기 공제 집계 요약, 세금 예측 데이터, 다음 신고 기한
- `response_format: { type: 'json_object' }`

#### LLM 응답 구조 (`LlmInsightResult`)

```typescript
interface LlmInsightResult {
  summary: string;
  risk_level: 'low' | 'medium' | 'high';
  action_items: string[];
}
```

#### API 엔드포인트

| Method | Path | Auth | Response |
|---|---|---|---|
| `POST` | `/insights/generate` | JWT | `{ summary, risk_level, action_items }` |
| `GET` | `/insights/latest` | JWT | `{ id, summary, risk_level, action_items, created_at }` |

---

### 6.9 Reports Module

**경로**: `src/reports/`  
**컨트롤러 prefix**: `/reports`  
**모든 엔드포인트**: `JwtAuthGuard` 적용  
**`CurrentUser` 데코레이터** 사용

#### DTOs

```typescript
class GenerateReportDto {
  @IsDateString()   period_start: string;   // 'YYYY-MM-DD'
  @IsDateString()   period_end: string;
  @IsIn(['general', 'simplified']) report_type: 'general' | 'simplified';
}

class ConfirmReportDto {
  @IsBoolean()    confirmed: boolean;
  @IsOptional()   corrections?: {
    total_output_tax?: number;
    total_input_tax?: number;
  };
}
```

#### 서비스 메서드

| 메서드 | 설명 |
|---|---|
| `generateReport(userId, dto)` | 기간 내 공제 가능 영수증 집계 → 매입처별 그룹화 → Report 저장 → PDF 생성 → S3 업로드 |
| `getUserReports(userId)` | 사용자 신고서 목록 |
| `getReportById(reportId, userId)` | 신고서 상세 |
| `confirmReport(reportId, userId, dto)` | 금액 수정 + 확정 → (수정 시) PDF 재생성 |
| `getReportPdfUrl(reportId, userId)` | S3 PDF URL 반환 |

#### PDF 생성 (`buildPdf`)

- pdfkit CommonJS 임포트: `const PDFDocument = require('pdfkit') as typeof import('pdfkit')`
- 한글 폰트 로딩 순서: `PDF_FONT_PATH` env → `assets/fonts/NanumGothic.ttf` → pdfkit 내장 Helvetica (폴백)
- 포함 내용: 제목, 신고 기간, 매출세액, 매입세액, 납부(환급)세액, 매입처별 세금계산서 합계표
- `total_output_tax`는 현재 0으로 고정 (별도 매출 데이터 모듈 미연동)

#### API 엔드포인트

| Method | Path | Auth | Request Body | Response |
|---|---|---|---|---|
| `POST` | `/reports/generate` | JWT | `GenerateReportDto` | `{ report_id, total_output_tax, total_input_tax, final_tax, pdf_url, is_user_confirmed, grouped_suppliers }` |
| `GET` | `/reports` | JWT | - | `Report[]` |
| `GET` | `/reports/:id` | JWT | - | Report 상세 (grouped_suppliers 포함) |
| `PATCH` | `/reports/:id/confirm` | JWT | `ConfirmReportDto` | `{ report_id, is_user_confirmed, confirmed_at, total_output_tax, total_input_tax, final_tax, pdf_url }` |
| `GET` | `/reports/:id/pdf` | JWT | - | `{ pdf_url: string }` |

---

## 7. 전체 API 엔드포인트 요약

| Method | Path | Auth | 설명 |
|---|---|---|---|
| `POST` | `/auth/register` | 없음 | 회원가입 |
| `POST` | `/auth/login` | 없음 | 로그인 (JWT 발급) |
| `GET` | `/auth/me` | JWT | 내 프로필 조회 |
| `POST` | `/receipts/upload` | JWT | 영수증 이미지 업로드 + OCR |
| `GET` | `/receipts` | JWT | 영수증 목록 조회 |
| `GET` | `/receipts/:id` | JWT | 영수증 상세 조회 |
| `PATCH` | `/receipts/:id/confirm` | JWT | OCR 결과 확정 |
| `DELETE` | `/receipts/:id` | JWT | 영수증 삭제 |
| `POST` | `/validation/business` | JWT | 사업자번호 직접 검증 |
| `POST` | `/validation/receipt/:receipt_id` | JWT | 영수증 사업자번호 검증 |
| `GET` | `/validation/receipt/:receipt_id` | JWT | 검증 결과 조회 |
| `POST` | `/rag/embed` | Admin Key | 세법 조문 임베딩 저장 |
| `POST` | `/rag/search` | JWT | 관련 세법 조문 검색 |
| `POST` | `/deduction/analyze/:receipt_id` | JWT | 매입세액 공제 판단 (LLM + RAG) |
| `GET` | `/deduction/user/summary` | JWT | 사용자 공제 집계 통계 |
| `GET` | `/deduction/:receipt_id` | JWT | 공제 판단 결과 조회 |
| `POST` | `/insights/generate` | JWT | AI 인사이트 생성 |
| `GET` | `/insights/latest` | JWT | 최신 인사이트 조회 |
| `POST` | `/reports/generate` | JWT | 신고서 생성 + PDF |
| `GET` | `/reports` | JWT | 신고서 목록 |
| `GET` | `/reports/:id` | JWT | 신고서 상세 |
| `PATCH` | `/reports/:id/confirm` | JWT | 신고서 확정 |
| `GET` | `/reports/:id/pdf` | JWT | PDF URL 조회 |
| `GET` | `/api` | 없음 | Swagger UI |

총 **23개** 엔드포인트

---

## 8. 공통 컴포넌트

### `CurrentUser` 데코레이터

**경로**: `src/common/decorators/current-user.decorator.ts`

```typescript
export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ user: unknown }>();
    return request.user;
  },
);
```

`JwtStrategy.validate()` 반환값 `JwtUser { userId: string, email: string }`을 컨트롤러 파라미터로 주입한다.  
`JwtUser` 인터페이스는 `src/auth/jwt-user.interface.ts`에 정의되어 있으며 모든 컨트롤러에서 공유된다.

### `JwtAuthGuard`

**경로**: `src/auth/guards/jwt-auth.guard.ts`  
`AuthGuard('jwt')` 확장. `@UseGuards(JwtAuthGuard)`로 적용한다.

### `AdminGuard`

**경로**: `src/rag/guards/admin.guard.ts`  
`X-Admin-Key` 요청 헤더를 `ADMIN_API_KEY` 환경 변수와 비교한다. 불일치 시 `UnauthorizedException`.

### 데이터베이스 설정

**경로**: `src/database/data-source.ts`

```typescript
import * as dotenv from 'dotenv';
dotenv.config();   // 마이그레이션 CLI 실행 시 .env 직접 로드

export const dataSourceOptions: DataSourceOptions = {
  type: 'postgres',
  host:     process.env.DB_HOST || 'localhost',
  port:     parseInt(process.env.DB_PORT || '5432'),
  username: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASS || 'postgres',
  database: process.env.DB_NAME || 'taxai',
  entities:   ['dist/**/*.entity{.ts,.js}'],
  migrations: ['dist/migrations/*{.ts,.js}'],
  synchronize: process.env.NODE_ENV !== 'production',
  logging:     process.env.NODE_ENV === 'development',
};

const dataSource = new DataSource(dataSourceOptions);
export default dataSource;  // TypeORM CLI용 default export
```

### Swagger

**경로**: `src/main.ts`  
`/api`에서 Swagger UI 제공. `DocumentBuilder` 기본 설정만 적용되어 있어 타이틀·설명 등은 추가 설정 필요.

---

## 9. 인증 흐름

```
클라이언트
  │
  ├─ POST /auth/register or /auth/login
  │     └─ 응답: { access_token: "eyJ..." }
  │
  └─ 이후 요청: Authorization: Bearer <access_token>
        │
        └─ JwtAuthGuard → JwtStrategy.validate()
              └─ req.user = JwtUser { userId: string, email: string }
```

JWT Payload:
```json
{ "sub": "550e8400-e29b-41d4-a716-446655440000", "email": "user@example.com", "iat": ..., "exp": ... }
```
> `sub`는 `User.id` (UUID 문자열). `JwtStrategy.validate()` 반환값은 `ParsedPayload { userId: string, email: string }`.

JWT 만료: `JWT_EXPIRES_IN` 환경 변수 (기본 `7d`)

---

## 10. 인프라 구성

### Dockerfile (multi-stage)

```
builder stage  (node:20-alpine)
  ├── npm ci (devDeps 포함)
  └── npm run build → dist/

production stage  (node:20-alpine)
  ├── npm ci --only=production
  ├── COPY dist/ from builder
  ├── COPY assets/ (한글 폰트 등)
  └── CMD ["node", "dist/main"]
```

### Docker Compose (`docker-compose.yml`)

| 서비스 | 이미지 | 포트 | 역할 |
|---|---|---|---|
| `app` | `./Dockerfile` (target: production) | `3000` | NestJS 앱 |
| `db` | `pgvector/pgvector:pg16` | 내부 `5432` | PostgreSQL 16 + pgvector |
| `nginx` | `nginx:alpine` | `80`, `443` | 리버스 프록시 |

`app`은 `db`가 `service_healthy` 상태가 된 후에 시작된다.  
DB 헬스체크: `pg_isready -U ${DB_USER} -d taxai` (10s 간격, 5회 재시도)

### Nginx (`nginx.conf`)

| 설정 | 값 | 이유 |
|---|---|---|
| `rate=30r/s` / `burst=50` | Rate Limit | API 남용 방지 |
| `proxy_read_timeout 120s` | 타임아웃 | OCR·LLM 장시간 호출 허용 |
| `client_max_body_size 10m` | 업로드 크기 | multer 10MB 제한과 일치 |
| HTTPS 블록 | 주석 처리 | SSL 인증서 설정 후 활성화 |

### `.dockerignore`

`node_modules`, `dist`, `.env`, `.env.*`, `.git`, `coverage`, `*.log`, `.DS_Store`, `.vscode`, `.idea`, `README.md`, `TAX-AI_Backend_Spec.md`

---

## 11. 미구현 항목

아래 항목은 엔티티만 존재하고 서비스/컨트롤러/모듈이 구현되지 않았다.

### Timeseries Module (세금 예측 + 이상치 탐지)

- 엔티티: `Timeseries`, `Prediction` (`src/timeseries/entities/`)
- 미구현: `timeseries.service.ts`, `timeseries.controller.ts`, `timeseries.module.ts`
- 필요 API (스펙 기준):
  - `POST /timeseries` — 일별 매출/VAT 데이터 적재
  - `GET /timeseries/:userId` — 사용자 시계열 조회
  - `POST /timeseries/predict` — 선형회귀 기반 다음달 VAT 예측 + 이상치 탐지

> **영향**: `InsightsService`에서 `predictionsRepository`를 참조하나, 실제 예측 데이터가 없으면 `latestPrediction`이 `null`이 되어 인사이트에 "예측 데이터 없음"으로 표기된다.

### 기타 개선 필요 사항

- PDF `total_output_tax`: 별도 매출 데이터 없어 항상 0 — 매출 모듈 연동 필요
