import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class S3Service {
  private readonly s3Client: S3Client;
  private readonly bucket: string;
  private readonly region: string;

  constructor(private configService: ConfigService) {
    this.s3Client = new S3Client({
      region: this.configService.get<string>('AWS_REGION') ?? '',
      credentials: {
        accessKeyId: this.configService.get<string>('AWS_ACCESS_KEY_ID') ?? '',
        secretAccessKey:
          this.configService.get<string>('AWS_SECRET_ACCESS_KEY') ?? '',
      },
    });
    this.bucket = this.configService.get<string>('AWS_S3_BUCKET') ?? '';
    this.region = this.configService.get<string>('AWS_REGION') ?? '';
  }

  async upload(
    buffer: Buffer,
    key: string,
    contentType: string,
  ): Promise<string> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: key,
      Body: buffer,
      ContentType: contentType,
    });

    await this.s3Client.send(command);

    return `https://${this.bucket}.s3.${this.region}.amazonaws.com/${key}`;
  }

  async uploadReceiptImage(
    buffer: Buffer,
    contentType: string,
  ): Promise<string> {
    const key = `receipts/${uuidv4()}.${this.getExtension(contentType)}`;
    return this.upload(buffer, key, contentType);
  }

  async uploadReportPdf(buffer: Buffer, reportId: number): Promise<string> {
    const key = `reports/report_${reportId}.pdf`;
    return this.upload(buffer, key, 'application/pdf');
  }

  private getExtension(contentType: string): string {
    const extensions: Record<string, string> = {
      'image/jpeg': 'jpg',
      'image/png': 'png',
      'image/heic': 'heic',
    };
    return extensions[contentType] || 'jpg';
  }
}
