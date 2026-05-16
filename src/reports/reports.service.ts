import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import * as fs from 'fs';
import * as path from 'path';
import { Report, SupplierGroup } from './entities/report.entity';
import { Receipt } from '../receipts/entities/receipt.entity';
import { Deduction } from '../deduction/entities/deduction.entity';
import { S3Service } from '../s3/s3.service';
import { GenerateReportDto, ConfirmReportDto } from './dto/report.dto';

// pdfkit is a CommonJS module; require avoids ESM interop issues
// eslint-disable-next-line @typescript-eslint/no-require-imports
const PDFDocument = require('pdfkit') as typeof import('pdfkit');

@Injectable()
export class ReportsService {
  private readonly koreanFontPath: string | null;

  constructor(
    @InjectRepository(Report)
    private reportsRepository: Repository<Report>,
    @InjectRepository(Receipt)
    private receiptsRepository: Repository<Receipt>,
    @InjectRepository(Deduction)
    private deductionsRepository: Repository<Deduction>,
    private s3Service: S3Service,
    private configService: ConfigService,
  ) {
    const envFontPath = this.configService.get<string>('PDF_FONT_PATH');
    const defaultFontPath = path.join(
      process.cwd(),
      'assets',
      'fonts',
      'NanumGothic.ttf',
    );

    if (envFontPath && fs.existsSync(envFontPath)) {
      this.koreanFontPath = envFontPath;
    } else if (fs.existsSync(defaultFontPath)) {
      this.koreanFontPath = defaultFontPath;
    } else {
      this.koreanFontPath = null;
    }
  }

  async generateReport(
    userId: number,
    dto: GenerateReportDto,
  ): Promise<Report> {
    const periodStart = new Date(dto.period_start);
    const periodEnd = new Date(dto.period_end);

    const receipts = await this.receiptsRepository
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.deductions', 'd')
      .where('r.user_id = :userId', { userId })
      .andWhere('r.transaction_date >= :start', { start: periodStart })
      .andWhere('r.transaction_date <= :end', { end: periodEnd })
      .andWhere('d.is_deductible = true')
      .getMany();

    const groupedMap = new Map<string, SupplierGroup>();
    let totalInputTax = 0;

    for (const receipt of receipts) {
      const key = receipt.business_number ?? receipt.store_name ?? 'UNKNOWN';
      const deductibleVat = receipt.deductions
        .filter((d) => d.is_deductible)
        .reduce(
          (sum, d) => sum + (d.deductible_amount ?? receipt.vat_amount ?? 0),
          0,
        );

      if (!groupedMap.has(key)) {
        groupedMap.set(key, {
          business_number: receipt.business_number ?? '',
          store_name: receipt.store_name ?? '',
          total_supply_amount: 0,
          total_vat: 0,
        });
      }

      const group = groupedMap.get(key)!;
      group.total_supply_amount += receipt.total_amount ?? 0;
      group.total_vat += deductibleVat;
      totalInputTax += deductibleVat;
    }

    const groupedSuppliers = Array.from(groupedMap.values());

    // total_output_tax: 매출세액 — 현재 스펙에서 별도 매출 데이터가 없으므로 0으로 처리
    // 실제 서비스에서는 매출 데이터 모듈과 연동 필요
    const totalOutputTax = 0;
    const finalTax = totalOutputTax - totalInputTax;

    const report = this.reportsRepository.create({
      user_id: userId,
      period_start: periodStart,
      period_end: periodEnd,
      report_type: dto.report_type,
      total_output_tax: totalOutputTax,
      total_input_tax: totalInputTax,
      final_tax: finalTax,
      grouped_suppliers: groupedSuppliers,
      is_user_confirmed: false,
    });

    const savedReport = await this.reportsRepository.save(report);

    const pdfBuffer = await this.buildPdf(savedReport);
    const pdfUrl = await this.s3Service.uploadReportPdf(
      pdfBuffer,
      savedReport.id,
    );

    savedReport.pdf_url = pdfUrl;
    return this.reportsRepository.save(savedReport);
  }

  async getUserReports(userId: number): Promise<Report[]> {
    return this.reportsRepository.find({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });
  }

  async getReportById(reportId: number, userId: number): Promise<Report> {
    const report = await this.reportsRepository.findOne({
      where: { id: reportId, user_id: userId },
    });

    if (!report) {
      throw new HttpException('Report not found', HttpStatus.NOT_FOUND);
    }

    return report;
  }

  async confirmReport(
    reportId: number,
    userId: number,
    dto: ConfirmReportDto,
  ): Promise<Report> {
    const report = await this.getReportById(reportId, userId);

    if (dto.corrections) {
      if (dto.corrections.total_output_tax != null) {
        report.total_output_tax = dto.corrections.total_output_tax;
      }
      if (dto.corrections.total_input_tax != null) {
        report.total_input_tax = dto.corrections.total_input_tax;
      }
      report.final_tax = report.total_output_tax - report.total_input_tax;
    }

    report.is_user_confirmed = dto.confirmed;
    report.confirmed_at = dto.confirmed
      ? new Date()
      : (null as unknown as Date);

    if (dto.corrections) {
      const pdfBuffer = await this.buildPdf(report);
      report.pdf_url = await this.s3Service.uploadReportPdf(
        pdfBuffer,
        report.id,
      );
    }

    return this.reportsRepository.save(report);
  }

  async getReportPdfUrl(
    reportId: number,
    userId: number,
  ): Promise<{ pdf_url: string }> {
    const report = await this.getReportById(reportId, userId);

    if (!report.pdf_url) {
      throw new HttpException(
        'PDF가 아직 생성되지 않았습니다.',
        HttpStatus.NOT_FOUND,
      );
    }

    return { pdf_url: report.pdf_url };
  }

  private buildPdf(report: Report): Promise<Buffer> {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50, size: 'A4' });
      const buffers: Buffer[] = [];

      doc.on('data', (chunk: Buffer) => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', reject);

      if (this.koreanFontPath) {
        doc.registerFont('Korean', this.koreanFontPath);
        doc.font('Korean');
      }

      const fmt = (n: number) => n.toLocaleString('ko-KR');
      const reportTypeLabel =
        report.report_type === 'simplified' ? '간이과세자' : '일반과세자';
      const periodLabel = `${this.formatDate(report.period_start)} ~ ${this.formatDate(report.period_end)}`;

      // 제목
      doc.fontSize(18).text('부가가치세 신고서', { align: 'center' });
      doc.fontSize(12).text(`(${reportTypeLabel})`, { align: 'center' });
      doc.moveDown();

      // 신고 정보
      doc.fontSize(11);
      doc.text(`신고 기간: ${periodLabel}`);
      doc.text(`신고서 번호: ${report.id}`);
      doc.text(`작성일: ${this.formatDate(new Date())}`);
      doc.moveDown();

      // 구분선
      doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
      doc.moveDown(0.5);

      // 매출세액
      doc.fontSize(13).text('[ 매출세액 ]');
      doc.fontSize(11);
      doc.text(`매출 공급가액:  ${fmt(report.total_output_tax / 0.1 || 0)} 원`);
      doc.text(`매출 세액:      ${fmt(report.total_output_tax)} 원`);
      doc.moveDown();

      // 매입세액
      doc.fontSize(13).text('[ 매입세액 ]');
      doc.fontSize(11);
      doc.text(`매입 공급가액:  ${fmt(report.total_input_tax / 0.1 || 0)} 원`);
      doc.text(`공제 매입세액:  ${fmt(report.total_input_tax)} 원`);
      doc.moveDown();

      // 납부세액
      doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
      doc.moveDown(0.5);
      doc.fontSize(13).text('[ 납부(환급)세액 ]');
      doc
        .fontSize(12)
        .text(`납부세액:  ${fmt(report.final_tax)} 원`, { underline: true });
      doc.moveDown();

      // 매입처별 명세표
      if (report.grouped_suppliers && report.grouped_suppliers.length > 0) {
        doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
        doc.moveDown(0.5);
        doc.fontSize(13).text('[ 매입처별 세금계산서 합계표 ]');
        doc.moveDown(0.5);

        // 테이블 헤더
        const colX = { name: 50, biz: 180, supply: 330, vat: 450 };
        doc
          .fontSize(10)
          .text('상호명', colX.name, doc.y, { width: 120 })
          .text('사업자번호', colX.biz, doc.y - doc.currentLineHeight(), {
            width: 140,
          })
          .text('공급가액', colX.supply, doc.y - doc.currentLineHeight(), {
            width: 110,
            align: 'right',
          })
          .text('세액', colX.vat, doc.y - doc.currentLineHeight(), {
            width: 90,
            align: 'right',
          });
        doc.moveDown(0.3);
        doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
        doc.moveDown(0.3);

        for (const s of report.grouped_suppliers) {
          const rowY = doc.y;
          doc.text(s.store_name || '-', colX.name, rowY, { width: 120 });
          doc.text(s.business_number || '-', colX.biz, rowY, { width: 140 });
          doc.text(`${fmt(s.total_supply_amount)}`, colX.supply, rowY, {
            width: 110,
            align: 'right',
          });
          doc.text(`${fmt(s.total_vat)}`, colX.vat, rowY, {
            width: 90,
            align: 'right',
          });
          doc.moveDown(0.3);
        }

        doc.moveTo(50, doc.y).lineTo(545, doc.y).stroke();
        doc.moveDown(0.5);

        const totalSupply = report.grouped_suppliers.reduce(
          (s, g) => s + g.total_supply_amount,
          0,
        );
        const totalVat = report.grouped_suppliers.reduce(
          (s, g) => s + g.total_vat,
          0,
        );
        const sumY = doc.y;
        doc
          .fontSize(10)
          .text('합계', colX.name, sumY, { width: 120 })
          .text('', colX.biz, sumY, { width: 140 })
          .text(`${fmt(totalSupply)}`, colX.supply, sumY, {
            width: 110,
            align: 'right',
          })
          .text(`${fmt(totalVat)}`, colX.vat, sumY, {
            width: 90,
            align: 'right',
          });
        doc.moveDown();
      }

      // 면책 고지
      doc.moveDown();
      doc
        .fontSize(8)
        .fillColor('gray')
        .text(
          '본 신고서는 AI가 생성한 참고 자료입니다. 실제 신고 시 세무사 확인을 권장합니다.',
          { align: 'center' },
        );

      doc.end();
    });
  }

  private formatDate(date: Date): string {
    const d = new Date(date);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
