import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import { Deduction } from './entities/deduction.entity';
import { Receipt } from '../receipts/entities/receipt.entity';
import { Validation } from '../validation/entities/validation.entity';
import { RagService } from '../rag/rag.service';

interface LlmDeductionResult {
  is_deductible: boolean;
  confidence_score: number;
  reason: string;
  related_law: string;
  applicable_rate: number | null;
  deductible_amount: number;
}

@Injectable()
export class DeductionService {
  private readonly openai: OpenAI;
  private readonly model: string;

  constructor(
    @InjectRepository(Deduction)
    private deductionsRepository: Repository<Deduction>,
    @InjectRepository(Receipt)
    private receiptsRepository: Repository<Receipt>,
    @InjectRepository(Validation)
    private validationsRepository: Repository<Validation>,
    private ragService: RagService,
    private configService: ConfigService,
  ) {
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>('OPENAI_API_KEY') ?? '',
    });
    this.model = this.configService.get<string>('OPENAI_MODEL') ?? 'gpt-4o';
  }

  async analyzeDeduction(
    receiptId: number,
    userId: number,
  ): Promise<Deduction> {
    const receipt = await this.receiptsRepository.findOne({
      where: { id: receiptId, user_id: userId },
      relations: ['items'],
    });

    if (!receipt) {
      throw new HttpException('Receipt not found', HttpStatus.NOT_FOUND);
    }

    const validation = await this.validationsRepository.findOne({
      where: { receipt_id: receiptId },
    });

    const itemNames = receipt.items?.map((i) => i.item_name).join(', ') ?? '';
    const ragQuery = `${receipt.store_name ?? ''} ${itemNames} 매입세액공제`;
    const relevantLaws = await this.ragService.searchRelevantLaws(ragQuery, 5);

    const systemPrompt = `당신은 대한민국 부가가치세 전문 세무 AI입니다.
주어진 영수증 정보와 관련 세법 조문을 기반으로 매입세액 공제 가능 여부를 판단하세요.
반드시 JSON 형식으로만 응답하세요.
{
  "is_deductible": boolean,
  "confidence_score": number (0-1),
  "reason": "판단 근거 설명 (한국어, 2-3문장)",
  "related_law": "관련 법령 조문명",
  "applicable_rate": number or null,
  "deductible_amount": number
}`;

    const lawContext =
      relevantLaws.length > 0
        ? relevantLaws.map((l) => `[${l.article}] ${l.content}`).join('\n\n')
        : '관련 세법 조문을 찾을 수 없습니다. 일반 부가가치세법 원칙에 따라 판단하세요.';

    const userPrompt = `## 영수증 정보
- 공급자: ${receipt.store_name ?? '미상'}
- 사업자번호: ${receipt.business_number ?? '미상'}
- 거래일자: ${receipt.transaction_date?.toLocaleDateString() ?? '미상'}
- 공급가액: ${receipt.total_amount ?? 0}원
- 세액: ${receipt.vat_amount ?? 0}원
- 품목: ${JSON.stringify(receipt.items ?? [])}
- 구매 목적: ${receipt.purchase_purpose ?? '미입력'}

## 사업자 검증 결과
- 유효 여부: ${validation?.is_valid ?? '미검증'}
- 과세 유형: ${validation?.status ?? '미검증'}

## 관련 세법 조문
${lawContext}

위 정보를 바탕으로 이 거래의 매입세액 공제 가능 여부를 판단하세요.`;

    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
        response_format: { type: 'json_object' },
      });

      const content = response.choices[0]?.message?.content;
      if (!content) {
        throw new HttpException(
          'LLM 응답이 비어있습니다.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      const result = JSON.parse(content) as LlmDeductionResult;

      const existing = await this.deductionsRepository.findOne({
        where: { receipt_id: receiptId },
      });

      if (existing) {
        await this.deductionsRepository.update(existing.id, {
          is_deductible: result.is_deductible,
          confidence_score: result.confidence_score,
          reason: result.reason,
          related_law: result.related_law,
          applicable_rate: result.applicable_rate ?? undefined,
          deductible_amount: result.deductible_amount,
        });
        return this.deductionsRepository.findOne({
          where: { id: existing.id },
        }) as Promise<Deduction>;
      }

      const deduction = this.deductionsRepository.create({
        receipt_id: receiptId,
        is_deductible: result.is_deductible,
        confidence_score: result.confidence_score,
        reason: result.reason,
        related_law: result.related_law,
        applicable_rate: result.applicable_rate ?? undefined,
        deductible_amount: result.deductible_amount,
      });

      return this.deductionsRepository.save(deduction);
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new HttpException(
        `공제 판단 처리 중 오류가 발생했습니다: ${error instanceof Error ? error.message : String(error)}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async getDeductionByReceiptId(
    receiptId: number,
    userId: number,
  ): Promise<Deduction> {
    const receipt = await this.receiptsRepository.findOne({
      where: { id: receiptId, user_id: userId },
    });

    if (!receipt) {
      throw new HttpException('Receipt not found', HttpStatus.NOT_FOUND);
    }

    const deduction = await this.deductionsRepository.findOne({
      where: { receipt_id: receiptId },
    });

    if (!deduction) {
      throw new HttpException(
        'Deduction result not found',
        HttpStatus.NOT_FOUND,
      );
    }

    return deduction;
  }

  async getUserDeductionSummary(userId: number) {
    const receipts = await this.receiptsRepository.find({
      where: { user_id: userId },
      select: ['id'],
    });

    if (receipts.length === 0) {
      return {
        total_receipts: 0,
        deductible_count: 0,
        non_deductible_count: 0,
        pending_count: 0,
        total_deductible_amount: 0,
        total_vat_amount: 0,
      };
    }

    const receiptIds = receipts.map((r) => r.id);

    const deductions = await this.deductionsRepository
      .createQueryBuilder('d')
      .where('d.receipt_id IN (:...ids)', { ids: receiptIds })
      .getMany();

    const deductible = deductions.filter((d) => d.is_deductible);
    const nonDeductible = deductions.filter((d) => !d.is_deductible);
    const totalDeductibleAmount = deductible.reduce(
      (sum, d) => sum + (d.deductible_amount ?? 0),
      0,
    );

    const receiptsWithVat = (await this.receiptsRepository
      .createQueryBuilder('r')
      .select('SUM(r.vat_amount)', 'total')
      .where('r.user_id = :userId', { userId })
      .getRawOne()) as { total: string | null };

    return {
      total_receipts: receipts.length,
      deductible_count: deductible.length,
      non_deductible_count: nonDeductible.length,
      pending_count: receipts.length - deductions.length,
      total_deductible_amount: totalDeductibleAmount,
      total_vat_amount: parseFloat(receiptsWithVat?.total ?? '0') || 0,
    };
  }
}
