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
import type { RequestUser } from '../auth/request-user.interface';

@Controller('receipts')
@UseGuards(JwtAuthGuard)
export class ReceiptsController {
  constructor(private readonly receiptsService: ReceiptsService) {}

  @Post('upload')
  @UseInterceptors(FileInterceptor('file'))
  async uploadReceipt(
    @Request() req: RequestUser,
    @UploadedFile() file: Express.Multer.File,
    @Body('purchase_purpose') purchasePurpose?: string,
  ) {
    return this.receiptsService.uploadReceipt(
      req.user.userId,
      file,
      purchasePurpose,
    );
  }

  @Get()
  async getUserReceipts(@Request() req: RequestUser) {
    return this.receiptsService.getUserReceipts(req.user.userId);
  }

  @Get(':id')
  async getReceiptById(@Param('id') id: string, @Request() req: RequestUser) {
    return this.receiptsService.getReceiptById(parseInt(id), req.user.userId);
  }

  @Patch(':id/confirm')
  async confirmReceipt(
    @Param('id') id: string,
    @Request() req: RequestUser,
    @Body() confirmDto: ConfirmReceiptDto,
  ) {
    return this.receiptsService.confirmReceipt(
      parseInt(id),
      req.user.userId,
      confirmDto,
    );
  }

  @Delete(':id')
  async deleteReceipt(@Param('id') id: string, @Request() req: RequestUser) {
    return this.receiptsService.deleteReceipt(parseInt(id), req.user.userId);
  }
}
