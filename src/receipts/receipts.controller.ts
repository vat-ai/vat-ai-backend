import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  Request,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ReceiptsService } from './receipts.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { ConfirmReceiptDto } from './dto/receipt.dto';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import type { JwtUser } from '../auth/jwt-user.interface';

@Controller('receipts')
@UseGuards(JwtAuthGuard)
export class ReceiptsController {
  constructor(private readonly receiptsService: ReceiptsService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadReceipt(
    @CurrentUser() user: JwtUser,
    @UploadedFile() file: Express.Multer.File,
    @Body('purchase_purpose') purchasePurpose?: string,
  ) {
    return this.receiptsService.uploadReceipt(
      user.userId,
      file,
      purchasePurpose,
    );
  }

  @Get()
  async getUserReceipts(@CurrentUser() user: JwtUser) {
    return this.receiptsService.getUserReceipts(user.userId);
  }

  @Get(':id')
  async getReceiptById(@Param('id') id: string, @CurrentUser() user: JwtUser) {
    return this.receiptsService.getReceiptById(parseInt(id), user.userId);
  }

  @Patch(':id/confirm')
  async confirmReceipt(
    @Param('id') id: string,
    @CurrentUser() user: JwtUser,
    @Body() confirmDto: ConfirmReceiptDto,
  ) {
    return this.receiptsService.confirmReceipt(
      parseInt(id),
      user.userId,
      confirmDto,
    );
  }

  @Delete(':id')
  async deleteReceipt(@Param('id') id: string, @CurrentUser() user: JwtUser) {
    return this.receiptsService.deleteReceipt(parseInt(id), user.userId);
  }
}
