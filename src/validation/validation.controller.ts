import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  ParseIntPipe,
  UseGuards,
  Request,
} from '@nestjs/common';
import { ValidationService } from './validation.service';
import { ValidateBusinessDto } from './dto/validation.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtUser } from '../auth/jwt-user.interface';

@Controller('validation')
@UseGuards(JwtAuthGuard)
export class ValidationController {
  constructor(private readonly validationService: ValidationService) {}

  @Post('business')
  validateBusiness(@Body() dto: ValidateBusinessDto) {
    return this.validationService.validateBusiness(dto);
  }

  @Post('receipt/:receipt_id')
  validateReceiptBusiness(
    @Param('receipt_id', ParseIntPipe) receiptId: number,
    @CurrentUser() user: JwtUser,
  ) {
    return this.validationService.validateReceiptBusiness(
      receiptId,
      user.userId,
    );
  }

  @Get('receipt/:receipt_id')
  getValidationByReceipt(
    @Param('receipt_id', ParseIntPipe) receiptId: number,
    @CurrentUser() user: JwtUser,
  ) {
    return this.validationService.getValidationByReceipt(
      receiptId,
      user.userId,
    );
  }
}
