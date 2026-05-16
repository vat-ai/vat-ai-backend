import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import { OcrExtractedData } from './dto/ocr-result.dto';
import { OcrField } from './dto/ocr-field.dto';

interface NaverOcrResponse {
  images: Array<{
    fields: Array<{
      name: string;
      inferText: string;
      inferConfidence: number;
    }>;
  }>;
}

@Injectable()
export class OcrService {
  private readonly axiosInstance: AxiosInstance;
  private readonly apiUrl: string;
  private readonly secretKey: string;

  constructor(private configService: ConfigService) {
    this.apiUrl = this.configService.get<string>('NAVER_OCR_API_URL') ?? '';
    this.secretKey =
      this.configService.get<string>('NAVER_OCR_SECRET_KEY') ?? '';

    this.axiosInstance = axios.create({
      headers: {
        'X-OCR-SECRET': this.secretKey,
      },
    });
  }

  async processReceipt(
    imageBuffer: Buffer,
    mimeType: string,
  ): Promise<OcrExtractedData> {
    try {
      const base64Image = imageBuffer.toString('base64');

      const requestBody = {
        version: 'V2',
        requestId: uuidv4(),
        timestamp: Date.now(),
        images: [
          {
            format: this.getFormat(mimeType),
            name: 'receipt',
            data: base64Image,
          },
        ],
      };

      const response = await this.axiosInstance.post<NaverOcrResponse>(
        this.apiUrl,
        JSON.stringify(requestBody),
        {
          headers: {
            'Content-Type': 'application/json',
          },
        },
      );

      return this.extractData(response.data);
    } catch (error) {
      if (axios.isAxiosError(error)) {
        throw new HttpException(
          `OCR processing failed: ${error.message}`,
          HttpStatus.BAD_REQUEST,
        );
      }
      throw new HttpException(
        'OCR processing failed',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  private extractData(response: NaverOcrResponse): OcrExtractedData {
    const fields = response.images[0]?.fields || [];

    const extractedData: OcrExtractedData = {
      store_name: this.extractField(fields, '상호명'),
      business_number: this.extractField(fields, '사업자등록번호'),
      transaction_date: this.extractField(fields, '작성일자'),
      total_amount: this.extractNumberField(fields, '공급가액'),
      vat_amount: this.extractNumberField(fields, '세액'),
      items: this.extractItems(fields),
      confidence_score: this.calculateConfidence(fields),
      raw_text: fields.map((f) => f.inferText).join('\n'),
    };

    return extractedData;
  }

  private extractField(fields: OcrField[], fieldName: string): string {
    const field = fields.find((f) => f.name === fieldName);
    return field?.inferText || '';
  }

  private extractNumberField(fields: OcrField[], fieldName: string): number {
    const value = this.extractField(fields, fieldName);
    const numericValue = value.replace(/[^0-9.-]/g, '');
    return numericValue ? parseFloat(numericValue) : 0;
  }

  private extractItems(
    fields: OcrField[],
  ): Array<{ item_name: string; price: number; quantity: number }> {
    const items: Array<{ item_name: string; price: number; quantity: number }> =
      [];
    const itemFields = fields.filter((f) => f.name === '품목');

    for (const itemField of itemFields) {
      const itemText = itemField.inferText;
      const parts = String(itemText).split(/\s+/);

      if (parts.length >= 2) {
        const itemName = parts[0];
        const price =
          parseFloat(parts[parts.length - 1].replace(/[^0-9.-]/g, '')) || 0;
        const quantity =
          parts.length > 2 ? parseInt(parts[1].replace(/[^0-9]/g, '')) || 1 : 1;

        items.push({
          item_name: itemName,
          price,
          quantity,
        });
      }
    }

    return items;
  }

  private calculateConfidence(fields: OcrField[]): number {
    if (fields.length === 0) return 0;

    const totalConfidence = fields.reduce(
      (sum, field) => sum + (field.inferConfidence || 0),
      0,
    );
    return totalConfidence / fields.length;
  }

  private getFormat(mimeType: string): string {
    const formats: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/heic': 'heic',
    };
    return formats[mimeType] || 'jpg';
  }
}

function uuidv4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}
