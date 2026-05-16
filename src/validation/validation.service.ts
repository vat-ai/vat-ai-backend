import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import axios from 'axios';
import { Validation } from './entities/validation.entity';
import { Receipt } from '../receipts/entities/receipt.entity';
import { ValidateBusinessDto } from './dto/validation.dto';

interface NtsBusinessItem {
  b_no: string;
  b_stt: string;
  b_stt_cd: string;
  tax_type: string;
  tax_type_cd: string;
  end_dt: string;
  utcc_yn: string;
}

interface NtsApiResponse {
  status_code: string;
  request_cnt: number;
  match_cnt: number;
  data: NtsBusinessItem[];
}

@Injectable()
export class ValidationService {
  private readonly apiKey: string;
  private readonly apiUrl: string;

  constructor(
    private configService: ConfigService,
    @InjectRepository(Validation)
    private validationsRepository: Repository<Validation>,
    @InjectRepository(Receipt)
    private receiptsRepository: Repository<Receipt>,
  ) {
    this.apiKey = this.configService.get<string>('NTS_API_KEY') ?? '';
    this.apiUrl = this.configService.get<string>('NTS_API_URL') ?? '';
  }

  private normalizeBusinessNumber(businessNumber: string): string {
    return businessNumber.replace(/-/g, '');
  }

  async validateBusiness(validateBusinessDto: ValidateBusinessDto) {
    const normalizedNumber = this.normalizeBusinessNumber(
      validateBusinessDto.business_number,
    );

    try {
      const response = await axios.post<NtsApiResponse>(
        `${this.apiUrl}/status`,
        { b_no: [normalizedNumber] },
        {
          params: { serviceKey: this.apiKey },
          headers: { 'Content-Type': 'application/json' },
        },
      );

      const businessData = response.data.data?.[0];
      if (!businessData) {
        throw new HttpException(
          '사업자 정보를 찾을 수 없습니다.',
          HttpStatus.NOT_FOUND,
        );
      }

      const isValid = businessData.b_stt_cd === '01';

      return {
        is_valid: isValid,
        status: businessData.b_stt,
        tax_type: businessData.tax_type,
        business_number: validateBusinessDto.business_number,
      };
    } catch (error) {
      if (error instanceof HttpException) throw error;
      if (axios.isAxiosError(error)) {
        throw new HttpException(
          `국세청 API 호출 실패: ${error.message}`,
          HttpStatus.BAD_REQUEST,
        );
      }
      throw new HttpException(
        '사업자 검증 중 오류가 발생했습니다.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async validateReceiptBusiness(receiptId: number, userId: number) {
    const receipt = await this.receiptsRepository.findOne({
      where: { id: receiptId, user_id: userId },
    });

    if (!receipt) {
      throw new HttpException('Receipt not found', HttpStatus.NOT_FOUND);
    }

    if (!receipt.business_number) {
      throw new HttpException(
        '영수증에 사업자번호가 없습니다.',
        HttpStatus.BAD_REQUEST,
      );
    }

    const validationResult = await this.validateBusiness({
      business_number: receipt.business_number,
    });

    const existing = await this.validationsRepository.findOne({
      where: { receipt_id: receiptId },
    });

    if (existing) {
      existing.is_valid = validationResult.is_valid;
      existing.status = validationResult.status;
      existing.api_response = JSON.stringify(validationResult);
      await this.validationsRepository.save(existing);
    } else {
      const validation = this.validationsRepository.create({
        receipt_id: receiptId,
        is_valid: validationResult.is_valid,
        status: validationResult.status,
        api_response: JSON.stringify(validationResult),
      });
      await this.validationsRepository.save(validation);
    }

    return validationResult;
  }

  async getValidationByReceipt(receiptId: number, userId: number) {
    const receipt = await this.receiptsRepository.findOne({
      where: { id: receiptId, user_id: userId },
    });

    if (!receipt) {
      throw new HttpException('Receipt not found', HttpStatus.NOT_FOUND);
    }

    const validation = await this.validationsRepository.findOne({
      where: { receipt_id: receiptId },
    });

    if (!validation) {
      throw new HttpException('Validation not found', HttpStatus.NOT_FOUND);
    }

    return {
      id: validation.id,
      receipt_id: validation.receipt_id,
      is_valid: validation.is_valid,
      status: validation.status,
      api_response: validation.api_response
        ? (JSON.parse(validation.api_response) as Record<string, unknown>)
        : null,
      created_at: validation.created_at,
    };
  }
}
