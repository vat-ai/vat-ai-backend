import {
  Controller,
  Post,
  Get,
  Param,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { DeductionService } from './deduction.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtUser } from '../auth/jwt-user.interface';

@Controller('deduction')
@UseGuards(JwtAuthGuard)
export class DeductionController {
  constructor(private readonly deductionService: DeductionService) {}

  @Post('analyze/:receipt_id')
  async analyzeDeduction(
    @Param('receipt_id', ParseIntPipe) receiptId: number,
    @CurrentUser() user: JwtUser,
  ) {
    const deduction = await this.deductionService.analyzeDeduction(
      receiptId,
      user.userId,
    );
    return {
      receipt_id: receiptId,
      is_deductible: deduction.is_deductible,
      confidence_score: deduction.confidence_score,
      reason: deduction.reason,
      related_law: deduction.related_law,
      applicable_rate: deduction.applicable_rate ?? null,
      deductible_amount: deduction.deductible_amount ?? 0,
    };
  }

  @Get('user/summary')
  getUserSummary(@CurrentUser() user: JwtUser) {
    return this.deductionService.getUserDeductionSummary(user.userId);
  }

  @Get(':receipt_id')
  async getDeduction(
    @Param('receipt_id', ParseIntPipe) receiptId: number,
    @CurrentUser() user: JwtUser,
  ) {
    const deduction = await this.deductionService.getDeductionByReceiptId(
      receiptId,
      user.userId,
    );
    return {
      receipt_id: receiptId,
      is_deductible: deduction.is_deductible,
      confidence_score: deduction.confidence_score,
      reason: deduction.reason,
      related_law: deduction.related_law,
      applicable_rate: deduction.applicable_rate ?? null,
      deductible_amount: deduction.deductible_amount ?? 0,
      created_at: deduction.created_at,
    };
  }
}
