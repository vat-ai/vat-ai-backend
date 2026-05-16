import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { ReportsService } from './reports.service';
import { GenerateReportDto, ConfirmReportDto } from './dto/report.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtUser } from '../auth/jwt-user.interface';

@Controller('reports')
@UseGuards(JwtAuthGuard)
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Post('generate')
  async generate(@CurrentUser() user: JwtUser, @Body() dto: GenerateReportDto) {
    const report = await this.reportsService.generateReport(user.userId, dto);
    return {
      report_id: report.id,
      total_output_tax: report.total_output_tax,
      total_input_tax: report.total_input_tax,
      final_tax: report.final_tax,
      pdf_url: report.pdf_url,
      is_user_confirmed: report.is_user_confirmed,
      grouped_suppliers: report.grouped_suppliers ?? [],
    };
  }

  @Get()
  async getAll(@CurrentUser() user: JwtUser) {
    const reports = await this.reportsService.getUserReports(user.userId);
    return reports.map((r) => ({
      id: r.id,
      period_start: r.period_start,
      period_end: r.period_end,
      report_type: r.report_type,
      total_output_tax: r.total_output_tax,
      total_input_tax: r.total_input_tax,
      final_tax: r.final_tax,
      is_user_confirmed: r.is_user_confirmed,
      pdf_url: r.pdf_url,
      created_at: r.created_at,
    }));
  }

  @Get(':id')
  async getOne(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtUser,
  ) {
    const report = await this.reportsService.getReportById(id, user.userId);
    return {
      id: report.id,
      period_start: report.period_start,
      period_end: report.period_end,
      report_type: report.report_type,
      total_output_tax: report.total_output_tax,
      total_input_tax: report.total_input_tax,
      final_tax: report.final_tax,
      grouped_suppliers: report.grouped_suppliers ?? [],
      pdf_url: report.pdf_url,
      is_user_confirmed: report.is_user_confirmed,
      confirmed_at: report.confirmed_at,
      created_at: report.created_at,
    };
  }

  @Patch(':id/confirm')
  async confirm(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtUser,
    @Body() dto: ConfirmReportDto,
  ) {
    const report = await this.reportsService.confirmReport(
      id,
      user.userId,
      dto,
    );
    return {
      report_id: report.id,
      is_user_confirmed: report.is_user_confirmed,
      confirmed_at: report.confirmed_at,
      total_output_tax: report.total_output_tax,
      total_input_tax: report.total_input_tax,
      final_tax: report.final_tax,
      pdf_url: report.pdf_url,
    };
  }

  @Get(':id/pdf')
  getPdfUrl(
    @Param('id', ParseIntPipe) id: number,
    @CurrentUser() user: JwtUser,
  ) {
    return this.reportsService.getReportPdfUrl(id, user.userId);
  }
}
