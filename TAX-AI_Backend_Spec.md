# TAX-AI NestJS 백엔드 개발 명세서

> **소상공인을 위한 부가가치세 신고 지원 서비스 — 백엔드 구현 가이드**
> Claude Code 사용 기준으로 작성된 NestJS 백엔드 코드 작성 명세서입니다.

---

## 1. 프로젝트 개요

| 항목 | 내용 |
|------|------|
| 서비스명 | TAX-AI |
| 목적 | 소상공인의 부가가치세 신고 자동화 및 매입세액 공제 최대화 |
| 백엔드 프레임워크 | NestJS (TypeScript) |
| 런타임 | Node.js |
| 주요 외부 연동 | Naver CLOVA OCR, ChatGPT API, 국세청 API, AWS S3, PostgreSQL (pgvector) |

---

## 2. 기술 스택

```
- Framework      : NestJS (TypeScript)
- ORM            : TypeORM
- Database       : PostgreSQL + pgvector extension (AWS RDS)
- Object Storage : AWS S3 (영수증 이미지)
- AI / LLM       : OpenAI ChatGPT API (gpt-4o)
- OCR            : Naver CLOVA OCR API
- Vector DB      : PostgreSQL pgvector (세법 임베딩)
- Time Series    : Python sidecar (Prophet / LSTM) or node-based LSTM
- Reverse Proxy  : Nginx
- CI/CD          : GitHub Actions + Docker Hub + Docker Compose
- Cloud          : AWS EC2
```

---

## 3. 환경 변수 (.env)

```env
# App
PORT=3000
NODE_ENV=production

# Database
DB_HOST=
DB_PORT=5432
DB_USER=
DB_PASS=
DB_NAME=taxai

# AWS S3
AWS_REGION=ap-northeast-2
AWS_ACCESS_KEY_ID=
AWS_SECRET_ACCESS_KEY=
AWS_S3_BUCKET=

# Naver CLOVA OCR
NAVER_OCR_API_URL=
NAVER_OCR_SECRET_KEY=

# OpenAI
OPENAI_API_KEY=
OPENAI_MODEL=gpt-4o

# 국세청 사업자 검증 API
NTS_API_KEY=
NTS_API_URL=https://api.odcloud.kr/api/nts-businessman/v1

# JWT
JWT_SECRET=
JWT_EXPIRES_IN=7d

# Embedding Model (OpenAI)
EMBEDDING_MODEL=text-embedding-3-small
```

---

## 4. 데이터베이스 ERD — 엔티티 명세

### 4-1. `users` 테이블

```typescript
@Entity('users')
export class User {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ unique: true })
  email: string;

  @Column()
  password: string; // bcrypt hash

  @Column({ nullable: true })
  store_name: string;

  @Column({ nullable: true })
  business_number: string; // 사업자등록번호

  @CreateDateColumn()
  created_at: Date;
}
```

### 4-2. `receipts` 테이블

```typescript
@Entity('receipts')
export class Receipt {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  user_id: number;

  @Column({ nullable: true })
  store_name: string;        // 공급자 상호

  @Column({ nullable: true })
  business_number: string;   // 공급자 사업자번호

  @Column({ type: 'date', nullable: true })
  transaction_date: Date;    // 거래일자

  @Column({ type: 'float', nullable: true })
  total_amount: number;      // 공급가액

  @Column({ type: 'float', nullable: true })
  vat_amount: number;        // 세액

  @Column({ nullable: true })
  s3_image_url: string;      // 원본 이미지 S3 URL

  @Column({ type: 'text', nullable: true })
  raw_text: string;          // OCR raw 텍스트

  @Column({ nullable: true })
  purchase_purpose: string;  // 사용자 입력 구매 목적 (판매용, 복지용 등)

  @CreateDateColumn()
  created_at: Date;
}
```

### 4-3. `items` 테이블 (영수증 품목 상세)

```typescript
@Entity('items')
export class Item {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Receipt)
  @JoinColumn({ name: 'receipt_id' })
  receipt: Receipt;

  @Column()
  receipt_id: number;

  @Column()
  item_name: string;   // 품목명

  @Column({ type: 'float' })
  price: number;

  @Column({ type: 'int', default: 1 })
  quantity: number;
}
```

### 4-4. `ocr_results` 테이블

```typescript
@Entity('ocr_results')
export class OcrResult {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToOne(() => Receipt)
  @JoinColumn({ name: 'receipt_id' })
  receipt: Receipt;

  @Column()
  receipt_id: number;

  @Column({ type: 'jsonb' })
  extracted_json: object;    // OCR 추출 결과 JSON

  @Column({ type: 'float', default: 0 })
  confidence_score: number;

  @Column({ default: false })
  is_user_confirmed: boolean; // 사용자 검증 완료 여부

  @Column({ nullable: true })
  confirmed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
```

### 4-5. `validations` 테이블 (국세청 사업자 검증)

```typescript
@Entity('validations')
export class Validation {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Receipt)
  @JoinColumn({ name: 'receipt_id' })
  receipt: Receipt;

  @Column()
  receipt_id: number;

  @Column()
  is_valid: boolean;         // 유효 사업자 여부

  @Column({ nullable: true })
  status: string;            // 과세유형: 일반/간이/면세/폐업

  @Column({ type: 'text', nullable: true })
  api_response: string;      // 국세청 API 원문 응답

  @CreateDateColumn()
  created_at: Date;
}
```

### 4-6. `deductions` 테이블 (공제 판단 결과)

```typescript
@Entity('deductions')
export class Deduction {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Receipt)
  @JoinColumn({ name: 'receipt_id' })
  receipt: Receipt;

  @Column()
  receipt_id: number;

  @Column()
  is_deductible: boolean;    // 공제 가능 여부

  @Column({ type: 'text', nullable: true })
  reason: string;            // 판단 근거 설명

  @Column({ nullable: true })
  related_law: string;       // 관련 법령 조문

  @Column({ type: 'float', default: 0 })
  confidence_score: number;

  @CreateDateColumn()
  created_at: Date;
}
```

### 4-7. `timeseries` 테이블

```typescript
@Entity('timeseries')
export class Timeseries {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  user_id: number;

  @Column({ type: 'date' })
  date: Date;

  @Column({ type: 'float' })
  total_sales: number;   // 매출합계

  @Column({ type: 'float' })
  total_vat: number;     // 부가세합계
}
```

### 4-8. `predictions` 테이블

```typescript
@Entity('predictions')
export class Prediction {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  user_id: number;

  @Column({ type: 'date' })
  forecast_date: Date;

  @Column({ type: 'float' })
  predicted_tax: number;

  @Column({ default: false })
  anomaly_detected: boolean;

  @CreateDateColumn()
  created_at: Date;
}
```

### 4-9. `insights` 테이블

```typescript
@Entity('insights')
export class Insight {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  user_id: number;

  @ManyToOne(() => Prediction)
  @JoinColumn({ name: 'prediction_id' })
  prediction: Prediction;

  @Column()
  prediction_id: number;

  @ManyToOne(() => Deduction)
  @JoinColumn({ name: 'deduction_id' })
  deduction: Deduction;

  @Column()
  deduction_id: number;

  @Column({ type: 'text' })
  summary: string;       // LLM이 생성한 종합 인사이트 문장

  @Column({ nullable: true })
  risk_level: string;    // 'low' | 'medium' | 'high'

  @CreateDateColumn()
  created_at: Date;
}
```

### 4-10. `reports` 테이블 (신고서)

```typescript
@Entity('reports')
export class Report {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  user_id: number;

  @Column({ default: false })
  is_user_confirmed: boolean;

  @Column({ nullable: true })
  confirmed_at: Date;

  @Column({ type: 'float' })
  total_output_tax: number;  // 매출세액

  @Column({ type: 'float' })
  total_input_tax: number;   // 매입세액

  @Column({ type: 'float' })
  final_tax: number;         // 납부세액

  @Column({ nullable: true })
  pdf_url: string;           // S3 PDF URL

  @CreateDateColumn()
  created_at: Date;
}
```

### 4-11. `law_embeddings` 테이블 (pgvector — RAG용)

```typescript
// pgvector 익스텐션 필요: CREATE EXTENSION IF NOT EXISTS vector;
@Entity('law_embeddings')
export class LawEmbedding {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  source: string;        // 'VAT_LAW' | 'ENFORCEMENT_DECREE' | 'NTS_RULING'

  @Column({ type: 'text' })
  content: string;       // 법령 원문 청크

  @Column({ type: 'text', nullable: true })
  article: string;       // 조문 번호 (예: 제38조)

  // pgvector 컬럼: TypeORM 커스텀 컬럼 타입으로 처리
  @Column({ type: 'text' }) // raw SQL로 관리 권장
  embedding: string;     // vector(1536)

  @CreateDateColumn()
  created_at: Date;
}
```

---

## 5. 모듈 구조

```
src/
├── app.module.ts
├── main.ts
│
├── auth/                        # JWT 인증
│   ├── auth.module.ts
│   ├── auth.controller.ts
│   ├── auth.service.ts
│   ├── strategies/
│   │   └── jwt.strategy.ts
│   └── guards/
│       └── jwt-auth.guard.ts
│
├── users/                       # 사용자 관리
│   ├── users.module.ts
│   ├── users.controller.ts
│   ├── users.service.ts
│   └── entities/user.entity.ts
│
├── receipts/                    # 영수증 업로드 및 관리
│   ├── receipts.module.ts
│   ├── receipts.controller.ts
│   ├── receipts.service.ts
│   └── entities/receipt.entity.ts
│
├── ocr/                         # Naver CLOVA OCR 처리
│   ├── ocr.module.ts
│   ├── ocr.service.ts
│   └── dto/ocr-result.dto.ts
│
├── validation/                  # 국세청 사업자 검증
│   ├── validation.module.ts
│   ├── validation.service.ts
│   └── entities/validation.entity.ts
│
├── rag/                         # 세법 RAG (Vector DB 검색)
│   ├── rag.module.ts
│   ├── rag.service.ts
│   └── dto/rag-query.dto.ts
│
├── deduction/                   # 공제 판단 (LLM + RAG)
│   ├── deduction.module.ts
│   ├── deduction.service.ts
│   └── entities/deduction.entity.ts
│
├── timeseries/                  # 시계열 분석 및 세금 예측
│   ├── timeseries.module.ts
│   ├── timeseries.service.ts
│   └── entities/
│       ├── timeseries.entity.ts
│       └── prediction.entity.ts
│
├── insights/                    # AI 종합 인사이트 생성
│   ├── insights.module.ts
│   ├── insights.service.ts
│   └── entities/insight.entity.ts
│
├── reports/                     # 신고서 자동 생성 및 PDF
│   ├── reports.module.ts
│   ├── reports.controller.ts
│   ├── reports.service.ts
│   └── entities/report.entity.ts
│
├── s3/                          # AWS S3 업로드 공통 서비스
│   ├── s3.module.ts
│   └── s3.service.ts
│
└── common/
    ├── filters/http-exception.filter.ts
    ├── interceptors/logging.interceptor.ts
    └── decorators/current-user.decorator.ts
```

---

## 6. API 엔드포인트 명세

### 6-1. 인증 (`/auth`)

| Method | Path | 설명 | 인증 필요 |
|--------|------|------|-----------|
| POST | `/auth/register` | 회원가입 | X |
| POST | `/auth/login` | 로그인 → JWT 발급 | X |
| GET | `/auth/me` | 내 정보 조회 | O |

**Request Body — Register:**
```json
{
  "email": "user@example.com",
  "password": "string",
  "store_name": "박새로이 포차",
  "business_number": "000-00-00000"
}
```

**Response — Login:**
```json
{
  "access_token": "eyJhbGci...",
  "user": { "id": 1, "email": "...", "store_name": "..." }
}
```

---

### 6-2. 영수증 (`/receipts`)

| Method | Path | 설명 | 인증 필요 |
|--------|------|------|-----------|
| POST | `/receipts/upload` | 영수증 이미지 업로드 → OCR 실행 → S3 저장 | O |
| GET | `/receipts` | 내 영수증 목록 조회 | O |
| GET | `/receipts/:id` | 영수증 상세 조회 (OCR 결과 포함) | O |
| PATCH | `/receipts/:id/confirm` | OCR 결과 사용자 확정 또는 수정 | O |
| DELETE | `/receipts/:id` | 영수증 삭제 | O |

**POST /receipts/upload — multipart/form-data:**
```
Fields:
  - file: File (image/jpeg, image/png)
  - purchase_purpose: string (optional, 예: "판매용", "복지용", "사무용")
```

**Response:**
```json
{
  "receipt_id": 42,
  "s3_url": "https://s3.../receipts/uuid.jpg",
  "ocr_result": {
    "store_name": "이마트",
    "business_number": "000-00-00000",
    "transaction_date": "2026-04-01",
    "total_amount": 50000,
    "vat_amount": 5000,
    "items": [
      { "item_name": "쌀 20kg", "price": 45000, "quantity": 1 },
      { "item_name": "식용유", "price": 5000, "quantity": 1 }
    ],
    "confidence_score": 0.95
  },
  "is_user_confirmed": false
}
```

**PATCH /receipts/:id/confirm — 사용자 검증/수정:**
```json
{
  "confirmed": true,
  "corrections": {
    "store_name": "이마트 용산점",
    "total_amount": 50000,
    "items": [
      { "item_name": "쌀 20kg", "price": 45000, "quantity": 1 }
    ]
  }
}
```

---

### 6-3. 사업자 검증 (`/validation`)

| Method | Path | 설명 | 인증 필요 |
|--------|------|------|-----------|
| POST | `/validation/business` | 사업자번호 국세청 검증 | O |
| GET | `/validation/receipt/:receipt_id` | 특정 영수증의 검증 결과 조회 | O |

**POST /validation/business:**
```json
{ "business_number": "000-00-00000" }
```

**Response:**
```json
{
  "is_valid": true,
  "status": "계속사업자",
  "tax_type": "일반과세자",
  "business_number": "000-00-00000"
}
```

---

### 6-4. 공제 판단 (`/deduction`)

| Method | Path | 설명 | 인증 필요 |
|--------|------|------|-----------|
| POST | `/deduction/analyze/:receipt_id` | 특정 영수증 공제 판단 실행 | O |
| GET | `/deduction/:receipt_id` | 영수증 공제 판단 결과 조회 | O |
| GET | `/deduction/user/summary` | 내 전체 공제 가능/불가 요약 | O |

**POST /deduction/analyze/:receipt_id Response:**
```json
{
  "receipt_id": 42,
  "is_deductible": true,
  "confidence_score": 0.92,
  "reason": "식품도매업 사업자의 농수산물 매입으로 의제매입세액공제 대상에 해당합니다.",
  "related_law": "부가가치세법 제42조 (의제매입세액공제)",
  "applicable_rate": 0.0909,
  "deductible_amount": 4545
}
```

---

### 6-5. 세금 예측 (`/timeseries`)

| Method | Path | 설명 | 인증 필요 |
|--------|------|------|-----------|
| GET | `/timeseries/history` | 과거 매출/매입/세금 시계열 데이터 | O |
| POST | `/timeseries/predict` | 향후 부가세 예측 실행 | O |
| GET | `/timeseries/prediction/latest` | 최신 예측 결과 조회 | O |
| GET | `/timeseries/anomalies` | 이상 거래 탐지 결과 조회 | O |

**POST /timeseries/predict Response:**
```json
{
  "forecast": [
    { "date": "2026-07-01", "predicted_tax": 320000, "anomaly_detected": false },
    { "date": "2026-08-01", "predicted_tax": 345000, "anomaly_detected": false }
  ],
  "risk_summary": "최근 3개월 매입 패턴이 전년 동기 대비 40% 증가하였습니다. 세무조사 주의 구간입니다.",
  "risk_level": "medium"
}
```

---

### 6-6. 인사이트 (`/insights`)

| Method | Path | 설명 | 인증 필요 |
|--------|------|------|-----------|
| GET | `/insights/latest` | 최신 AI 종합 인사이트 조회 | O |
| POST | `/insights/generate` | 인사이트 생성 요청 | O |

**POST /insights/generate Response:**
```json
{
  "summary": "이번 분기 매입세액 공제 가능액은 총 125,000원입니다. 특히 식재료 구입 영수증 3건에서 의제매입세액공제가 적용되어 약 13,636원을 추가로 돌려받을 수 있습니다. 현금 매출 비중이 높아 다음 신고 시 현금영수증 발행 누락 여부를 확인하시길 권장합니다.",
  "risk_level": "low",
  "action_items": [
    "현금영수증 미발행 거래 3건 확인 필요",
    "다음 신고 기한: 2026-07-25"
  ]
}
```

---

### 6-7. 신고서 (`/reports`)

| Method | Path | 설명 | 인증 필요 |
|--------|------|------|-----------|
| POST | `/reports/generate` | 신고서 자동 생성 및 PDF 생성 | O |
| GET | `/reports` | 내 신고서 목록 | O |
| GET | `/reports/:id` | 신고서 상세 조회 | O |
| PATCH | `/reports/:id/confirm` | 최종 확정 또는 수정 요청 | O |
| GET | `/reports/:id/pdf` | PDF 다운로드 URL 반환 | O |

**POST /reports/generate Request:**
```json
{
  "period_start": "2026-01-01",
  "period_end": "2026-03-31",
  "report_type": "general" // "general" | "simplified"
}
```

**Response:**
```json
{
  "report_id": 7,
  "total_output_tax": 500000,
  "total_input_tax": 125000,
  "final_tax": 375000,
  "pdf_url": "https://s3.../reports/report_7.pdf",
  "is_user_confirmed": false,
  "grouped_suppliers": [
    {
      "business_number": "000-00-00000",
      "store_name": "이마트",
      "total_supply_amount": 500000,
      "total_vat": 50000
    }
  ]
}
```

---

### 6-8. RAG 세법 검색 (`/rag`) — Internal / Admin

| Method | Path | 설명 | 인증 필요 |
|--------|------|------|-----------|
| POST | `/rag/embed` | 법령 데이터 임베딩 저장 (관리자) | Admin |
| POST | `/rag/search` | 유사도 기반 법령 검색 | O |

**POST /rag/search:**
```json
{
  "query": "음식점업 식재료 의제매입세액공제 요건",
  "top_k": 5
}
```

---

## 7. 핵심 서비스 구현 명세

### 7-1. OCR 서비스 (`OcrService`)

```typescript
// ocr/ocr.service.ts
// Naver CLOVA OCR API 호출 후 구조화된 JSON 반환

async processReceipt(imageBuffer: Buffer, mimeType: string): Promise<OcrExtractedData> {
  // 1. Naver CLOVA OCR API 호출 (multipart/form-data)
  //    POST {NAVER_OCR_API_URL}
  //    Headers: X-OCR-SECRET: {NAVER_OCR_SECRET_KEY}
  //    Body: { version, requestId, timestamp, images: [{ format, name, data: base64 }] }

  // 2. 응답에서 필드 추출:
  //    - store_name: fields[type=상호명].inferText
  //    - business_number: fields[type=사업자등록번호].inferText
  //    - transaction_date: fields[type=작성일자].inferText
  //    - items: fields[type=품목].map(...)
  //    - total_amount: fields[type=공급가액].inferText
  //    - vat_amount: fields[type=세액].inferText
  //    - confidence_score: 전체 필드 평균 confidence

  // 3. OcrExtractedData DTO로 정규화 후 반환
}
```

**OcrExtractedData DTO:**
```typescript
export class OcrExtractedData {
  store_name: string;
  business_number: string;
  transaction_date: string;   // 'YYYY-MM-DD'
  total_amount: number;
  vat_amount: number;
  items: Array<{ item_name: string; price: number; quantity: number }>;
  confidence_score: number;
  raw_text: string;
}
```

---

### 7-2. RAG 서비스 (`RagService`)

```typescript
// rag/rag.service.ts

// [임베딩 저장]
async embedLawDocument(content: string, source: string, article: string): Promise<void> {
  // 1. OpenAI Embeddings API 호출
  //    POST https://api.openai.com/v1/embeddings
  //    { model: EMBEDDING_MODEL, input: content }
  // 2. 반환된 vector(1536)를 pgvector 컬럼에 저장
  //    INSERT INTO law_embeddings (source, content, article, embedding)
  //    VALUES ($1, $2, $3, $4::vector)
}

// [유사도 검색]
async searchRelevantLaws(query: string, topK: number = 5): Promise<LawEmbedding[]> {
  // 1. query를 OpenAI Embeddings API로 벡터화
  // 2. pgvector 코사인 유사도 검색:
  //    SELECT *, (embedding <=> $1::vector) AS distance
  //    FROM law_embeddings
  //    ORDER BY distance ASC
  //    LIMIT $2
  // 3. 관련 법령 청크 배열 반환
}
```

---

### 7-3. 공제 판단 서비스 (`DeductionService`)

```typescript
// deduction/deduction.service.ts

async analyzeDeduction(receiptId: number, userId: number): Promise<Deduction> {
  // Step 1: DB에서 영수증 + OCR 결과 + 사업자 검증 결과 조회
  const receipt = await this.receiptsRepo.findOne(receiptId, { relations: ['ocr_result'] });
  const validation = await this.validationRepo.findOne({ receipt_id: receiptId });

  // Step 2: RAG — 관련 세법 검색
  const query = `${receipt.store_name} ${receipt.items.map(i => i.item_name).join(', ')} 매입세액공제`;
  const relevantLaws = await this.ragService.searchRelevantLaws(query, 5);

  // Step 3: LLM 프롬프트 구성
  const systemPrompt = `
    당신은 대한민국 부가가치세 전문 세무 AI입니다.
    주어진 영수증 정보와 관련 세법 조문을 기반으로 매입세액 공제 가능 여부를 판단하세요.
    반드시 JSON 형식으로만 응답하세요.
    {
      "is_deductible": boolean,
      "confidence_score": number (0-1),
      "reason": "판단 근거 설명 (한국어, 2-3문장)",
      "related_law": "관련 법령 조문명",
      "applicable_rate": number or null,
      "deductible_amount": number
    }
  `;

  const userPrompt = `
    ## 영수증 정보
    - 공급자: ${receipt.store_name}
    - 사업자번호: ${receipt.business_number}
    - 거래일자: ${receipt.transaction_date}
    - 공급가액: ${receipt.total_amount}원
    - 세액: ${receipt.vat_amount}원
    - 품목: ${JSON.stringify(receipt.items)}
    - 구매 목적: ${receipt.purchase_purpose ?? '미입력'}

    ## 사업자 검증 결과
    - 유효 여부: ${validation.is_valid}
    - 과세 유형: ${validation.status}

    ## 관련 세법 조문
    ${relevantLaws.map(l => `[${l.article}] ${l.content}`).join('\n\n')}

    위 정보를 바탕으로 이 거래의 매입세액 공제 가능 여부를 판단하세요.
  `;

  // Step 4: OpenAI ChatGPT API 호출
  const response = await this.openai.chat.completions.create({
    model: process.env.OPENAI_MODEL,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userPrompt }
    ],
    response_format: { type: 'json_object' }
  });

  // Step 5: 결과 파싱 및 DB 저장
  const result = JSON.parse(response.choices[0].message.content);
  return this.deductionRepo.save({ receipt_id: receiptId, ...result });
}
```

---

### 7-4. 시계열 분석 서비스 (`TimeseriesService`)

```typescript
// timeseries/timeseries.service.ts

async predictTax(userId: number): Promise<Prediction[]> {
  // Step 1: 사용자 과거 거래 데이터 집계 (월별)
  //   SELECT DATE_TRUNC('month', transaction_date) as date,
  //          SUM(total_amount) as total_sales, SUM(vat_amount) as total_vat
  //   FROM receipts
  //   WHERE user_id = $1
  //   GROUP BY DATE_TRUNC('month', transaction_date)
  //   ORDER BY date ASC

  // Step 2: 최소 6개월 이상의 데이터가 있을 경우 LSTM/Prophet 예측 실행
  //   - 데이터 부족 시: 단순 이동평균(MA) 방식으로 예측
  //   - 데이터 충분 시: Python sidecar HTTP 호출 또는 brain.js LSTM 사용

  // Step 3: Isolation Forest 기반 이상치 탐지
  //   - 현재 월 매입세액이 최근 6개월 평균 ± 2σ 초과 시 anomaly_detected = true

  // Step 4: 예측 결과 DB 저장 및 반환
}

async detectAnomalies(userId: number): Promise<{ date: Date; amount: number; is_anomaly: boolean }[]> {
  // 이상치 탐지 로직:
  // 1. 최근 12개월 월별 매입세액 배열 생성
  // 2. 평균(μ)과 표준편차(σ) 계산
  // 3. |x - μ| > 2σ 인 월을 이상치로 분류
}
```

---

### 7-5. 인사이트 생성 서비스 (`InsightsService`)

```typescript
// insights/insights.service.ts

async generateInsight(userId: number): Promise<Insight> {
  // Step 1: 공제 판단 요약 집계
  //   - 이번 분기 공제 가능 총액, 불가 건수

  // Step 2: 시계열 예측 결과 조회

  // Step 3: LLM으로 종합 인사이트 생성
  const prompt = `
    소상공인 세무 어드바이저로서 다음 데이터를 바탕으로 친절하고 실용적인 세무 인사이트를 생성하세요.

    ## 이번 분기 공제 요약
    - 공제 가능 영수증: ${deductibleCount}건, 총 ${deductibleAmount}원
    - 공제 불가 영수증: ${nonDeductibleCount}건
    - 의제매입세액공제 적용 가능: ${specialDeductionAmount}원

    ## 세금 예측
    - 다음 달 예상 부가세: ${predictedTax}원
    - 리스크 수준: ${riskLevel}
    - 이상치 탐지 여부: ${anomalyDetected}

    3-4문장으로 핵심 인사이트와 실행 가능한 조언을 제공하세요.
  `;

  // LLM 호출 → summary 생성 → DB 저장
}
```

---

### 7-6. 신고서 생성 서비스 (`ReportsService`)

```typescript
// reports/reports.service.ts

async generateReport(userId: number, periodStart: Date, periodEnd: Date): Promise<Report> {
  // Step 1: 기간 내 공제 확정된 영수증 조회
  //   - WHERE user_id = userId AND transaction_date BETWEEN periodStart AND periodEnd
  //   - JOIN deductions ON deductions.receipt_id = receipts.id
  //   - WHERE deductions.is_deductible = true

  // Step 2: 사업자번호별 그룹화 및 공급가액 합산
  //   동일 사업자번호 기준으로 집계 (신고서 양식 요건)

  // Step 3: 납부세액 계산
  //   final_tax = total_output_tax - total_input_tax

  // Step 4: PDF 생성 (pdfkit 또는 puppeteer 활용)
  //   - 국세청 부가가치세 신고서 양식 구조에 맞게 매핑
  //   - 일반과세자: 일반/간이과세자 부가가치세 신고서
  //   - 매입/매출세액 합계표 자동 생성

  // Step 5: PDF → S3 업로드 → pdf_url 저장

  // Step 6: Report 엔티티 저장 및 반환
}
```

---

## 8. 공통 구현 사항

### 8-1. JWT 인증 가드

모든 `@UseGuards(JwtAuthGuard)` 적용 엔드포인트는 `Authorization: Bearer <token>` 헤더 필요.

### 8-2. 파일 업로드

`multer` + `@nestjs/platform-express` 사용. 허용 MIME: `image/jpeg`, `image/png`, `image/heic`. 최대 크기: 10MB.

### 8-3. S3 업로드 (`S3Service`)

```typescript
async upload(buffer: Buffer, key: string, contentType: string): Promise<string> {
  // PutObjectCommand 사용
  // 반환: https://{bucket}.s3.{region}.amazonaws.com/{key}
}
```

### 8-4. 에러 처리

모든 외부 API 호출(OCR, ChatGPT, 국세청)에 try-catch 적용. 실패 시 적절한 HttpException 반환.

```typescript
// 표준 에러 응답 형식
{
  "statusCode": 400,
  "message": "OCR 처리 중 오류가 발생했습니다.",
  "error": "Bad Request"
}
```

### 8-5. 로깅

`LoggingInterceptor`에서 모든 요청/응답 로그 기록. OCR 신뢰도, LLM 판단 결과, 국세청 API 응답은 별도 로그 테이블에 저장.

---

## 9. Docker 구성

### Dockerfile

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
RUN npm run build
EXPOSE 3000
CMD ["node", "dist/main"]
```

### docker-compose.yml

```yaml
version: '3.8'
services:
  app:
    build: .
    ports:
      - "3000:3000"
    env_file: .env
    depends_on:
      - db

  db:
    image: pgvector/pgvector:pg16
    environment:
      POSTGRES_DB: taxai
      POSTGRES_USER: ${DB_USER}
      POSTGRES_PASSWORD: ${DB_PASS}
    volumes:
      - pgdata:/var/lib/postgresql/data

  nginx:
    image: nginx:alpine
    ports:
      - "80:80"
      - "443:443"
    volumes:
      - ./nginx.conf:/etc/nginx/nginx.conf

volumes:
  pgdata:
```

---

## 10. 패키지 설치 명령

```bash
npm i @nestjs/typeorm typeorm pg \
      @nestjs/jwt @nestjs/passport passport passport-jwt \
      @nestjs/config \
      @aws-sdk/client-s3 \
      openai \
      axios \
      multer @types/multer \
      bcrypt @types/bcrypt \
      class-validator class-transformer \
      pdfkit @types/pdfkit \
      uuid @types/uuid
```

---

## 11. 개발 순서 (스프린트 기준)

| 순서 | 모듈 | 우선순위 |
|------|------|----------|
| 1 | DB 스키마 마이그레이션 (TypeORM) | 필수 |
| 2 | auth (JWT 회원가입/로그인) | 필수 |
| 3 | s3 (이미지 업로드) | 필수 |
| 4 | ocr (Naver CLOVA 연동) | 필수 |
| 5 | receipts (CRUD + OCR 트리거) | 필수 |
| 6 | validation (국세청 API) | 필수 |
| 7 | rag (pgvector 임베딩 + 검색) | 핵심 |
| 8 | deduction (LLM + RAG 공제 판단) | 핵심 |
| 9 | timeseries (예측 + 이상치 탐지) | 부가 |
| 10 | insights (LLM 종합 인사이트) | 부가 |
| 11 | reports (신고서 + PDF 생성) | 핵심 |

---

> **Note:** 법률 판단 결과는 참고용이며 실제 신고 시 세무사 확인을 권장합니다. 모든 API 응답에 해당 면책 문구를 포함하세요.
