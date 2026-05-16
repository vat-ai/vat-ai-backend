import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { Insight } from './entities/insight.entity';
import { Deduction } from '../deduction/entities/deduction.entity';
import { Receipt } from '../receipts/entities/receipt.entity';
import { Prediction } from '../timeseries/entities/prediction.entity';

interface LlmInsightResult {
  summary: string;
  risk_level: 'low' | 'medium' | 'high';
  action_items: string[];
}

@Injectable()
export class InsightsService {
  private readonly openai: OpenAI;
  private readonly model: string;

  constructor(
    @InjectRepository(Insight)
    private insightsRepository: Repository<Insight>,
    @InjectRepository(Deduction)
    private deductionsRepository: Repository<Deduction>,
    @InjectRepository(Receipt)
    private receiptsRepository: Repository<Receipt>,
    @InjectRepository(Prediction)
    private predictionsRepository: Repository<Prediction>,
    private configService: ConfigService,
  ) {
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>('OPENAI_API_KEY') ?? '',
    });
    this.model = this.configService.get<string>('OPENAI_MODEL') ?? 'gpt-4o';
  }

  async generateInsight(userId: string): Promise<Insight> {
    const now = new Date();
    const quarterStart = this.getQuarterStart(now);

    const receipts = await this.receiptsRepository
      .createQueryBuilder('r')
      .where('r.user_id = :userId', { userId })
      .andWhere('r.transaction_date >= :start', { start: quarterStart })
      .select(['r.id'])
      .getMany();

    const receiptIds = receipts.map((r) => r.id);

    let deductions: Deduction[] = [];
    let latestDeduction: Deduction | null = null;

    if (receiptIds.length > 0) {
      deductions = await this.deductionsRepository
        .createQueryBuilder('d')
        .where('d.receipt_id IN (:...ids)', { ids: receiptIds })
        .getMany();

      latestDeduction = await this.deductionsRepository
        .createQueryBuilder('d')
        .where('d.receipt_id IN (:...ids)', { ids: receiptIds })
        .orderBy('d.created_at', 'DESC')
        .getOne();
    }

    const deductible = deductions.filter((d) => d.is_deductible);
    const nonDeductible = deductions.filter((d) => !d.is_deductible);
    const deductibleAmount = deductible.reduce(
      (sum, d) => sum + (d.deductible_amount ?? 0),
      0,
    );
    const specialDeductionAmount = deductible
      .filter((d) => d.applicable_rate != null && d.applicable_rate > 0)
      .reduce((sum, d) => sum + (d.deductible_amount ?? 0), 0);

    const latestPrediction = await this.predictionsRepository.findOne({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });

    const predictedTax = latestPrediction?.predicted_tax ?? null;
    const anomalyDetected = latestPrediction?.anomaly_detected ?? false;
    const riskLevelFromAnomaly = anomalyDetected ? 'high' : 'low';

    const nextFilingDeadline = this.getNextFilingDeadline(now);

    const prompt = `소상공인 세무 어드바이저로서 다음 데이터를 바탕으로 친절하고 실용적인 세무 인사이트를 생성하세요.

## 이번 분기 공제 요약
- 분석 영수증: ${receipts.length}건 (공제 판단 완료: ${deductions.length}건)
- 공제 가능 영수증: ${deductible.length}건, 총 ${deductibleAmount.toLocaleString()}원
- 공제 불가 영수증: ${nonDeductible.length}건
- 의제매입세액공제 적용 가능: ${specialDeductionAmount.toLocaleString()}원

## 세금 예측
- 다음 달 예상 부가세: ${predictedTax != null ? `${predictedTax.toLocaleString()}원` : '예측 데이터 없음'}
- 이상치 탐지 여부: ${anomalyDetected ? '이상 거래 감지됨' : '정상'}
- 다음 신고 기한: ${nextFilingDeadline}

반드시 JSON 형식으로만 응답하세요:
{
  "summary": "3-4문장으로 핵심 인사이트와 실행 가능한 조언 (한국어)",
  "risk_level": "low | medium | high",
  "action_items": ["실행 가능한 조언 1", "실행 가능한 조언 2", ...]
}

risk_level 기준:
- low: 이상 없음, 공제 가능 항목 정상 처리 중
- medium: 일부 미처리 항목 있거나 주의 필요
- high: 이상 거래 탐지 또는 공제 불가 비율 높음`;

    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new HttpException(
          'LLM 응답이 비어있습니다.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const result = JSON.parse(content) as LlmInsightResult;

      const finalRiskLevel =
        result.risk_level ?? (anomalyDetected ? 'high' : riskLevelFromAnomaly);

      const insight = this.insightsRepository.create({
        user_id: userId,
        prediction_id: latestPrediction?.id ?? undefined,
        deduction_id: latestDeduction?.id ?? undefined,
        summary: result.summary,
        risk_level: finalRiskLevel,
        action_items: result.action_items ?? [],
      });

      return this.insightsRepository.save(insight);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new HttpException(
        `인사이트 생성 중 오류가 발생했습니다: ${error instanceof Error ? error.message : String(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async getLatestInsight(userId: string): Promise<Insight> {
    const insight = await this.insightsRepository.findOne({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });

    if (!insight) {
      throw new HttpException(
        '인사이트를 찾을 수 없습니다. 먼저 인사이트를 생성하세요.',
        HttpStatus.NOT_FOUND,
      );
    }

    return insight;
  }

  private getQuarterStart(date: Date): Date {
    const month = date.getMonth();
    const quarterStartMonth = Math.floor(month / 3) * 3;
    return new Date(date.getFullYear(), quarterStartMonth, 1);
  }

  private getNextFilingDeadline(date: Date): string {
    const month = date.getMonth() + 1;
    const year = date.getFullYear();

    // 부가세 신고: 1분기(1~3월) → 4/25, 2분기(4~6월) → 7/25, 3분기(7~9월) → 10/25, 4분기(10~12월) → 다음해 1/25
    if (month <= 3) return `${year}-04-25`;
    if (month <= 6) return `${year}-07-25`;
    if (month <= 9) return `${year}-10-25`;
    return `${year + 1}-01-25`;
  }
}
