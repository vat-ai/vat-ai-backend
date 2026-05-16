import { IsDateString, IsIn, IsBoolean, IsOptional } from 'class-validator';

export class GenerateReportDto {
  @IsDateString()
  period_start: string;

  @IsDateString()
  period_end: string;

  @IsIn(['general', 'simplified'])
  report_type: 'general' | 'simplified';
}

export class ConfirmReportDto {
  @IsBoolean()
  confirmed: boolean;

  @IsOptional()
  corrections?: {
    total_output_tax?: number;
    total_input_tax?: number;
  };
}
