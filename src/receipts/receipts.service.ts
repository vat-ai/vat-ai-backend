import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Receipt } from './entities/receipt.entity';
import { Item } from './entities/item.entity';
import { OcrResult } from '../ocr/entities/ocr-result.entity';
import { OcrService } from '../ocr/ocr.service';
import { S3Service } from '../s3/s3.service';
import { ConfirmReceiptDto } from './dto/receipt.dto';

@Injectable()
export class ReceiptsService {
  constructor(
    @InjectRepository(Receipt)
    private receiptsRepository: Repository<Receipt>,
    @InjectRepository(Item)
    private itemsRepository: Repository<Item>,
    @InjectRepository(OcrResult)
    private ocrResultsRepository: Repository<OcrResult>,
    private ocrService: OcrService,
    private s3Service: S3Service,
  ) {}

  async uploadReceipt(
    userId: string,
    file: Express.Multer.File,
    purchasePurpose?: string,
  ) {
    try {
      const s3Url = await this.s3Service.uploadReceiptImage(
        file.buffer,
        file.mimetype,
      );

      const ocrData = await this.ocrService.processReceipt(
        file.buffer,
        file.mimetype,
      );

      const receipt = this.receiptsRepository.create({
        user_id: userId,
        store_name: ocrData.store_name,
        business_number: ocrData.business_number,
        transaction_date: ocrData.transaction_date
          ? new Date(ocrData.transaction_date)
          : undefined,
        total_amount: ocrData.total_amount,
        vat_amount: ocrData.vat_amount,
        s3_image_url: s3Url,
        raw_text: ocrData.raw_text,
        purchase_purpose: purchasePurpose,
      });

      const savedReceipt = await this.receiptsRepository.save(receipt);

      const items = ocrData.items.map((item) =>
        this.itemsRepository.create({
          receipt_id: savedReceipt.id,
          item_name: item.item_name,
          price: item.price,
          quantity: item.quantity,
        }),
      );
      await this.itemsRepository.save(items);

      const ocrResult = this.ocrResultsRepository.create({
        receipt_id: savedReceipt.id,
        extracted_json: ocrData,
        confidence_score: ocrData.confidence_score,
        is_user_confirmed: false,
      });
      await this.ocrResultsRepository.save(ocrResult);

      return {
        receipt_id: savedReceipt.id,
        s3_url: s3Url,
        ocr_result: {
          ...ocrData,
          items,
        },
        is_user_confirmed: false,
      };
    } catch (error) {
      throw new HttpException(
        `Failed to upload receipt: ${error}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async getUserReceipts(userId: string) {
    const receipts = await this.receiptsRepository.find({
      where: { user_id: userId },
      relations: ['items', 'ocr_results'],
      order: { created_at: 'DESC' },
    });

    return receipts.map((receipt) => ({
      id: receipt.id,
      store_name: receipt.store_name,
      business_number: receipt.business_number,
      transaction_date: receipt.transaction_date,
      total_amount: receipt.total_amount,
      vat_amount: receipt.vat_amount,
      s3_image_url: receipt.s3_image_url,
      purchase_purpose: receipt.purchase_purpose,
      items: receipt.items,
      ocr_result: receipt.ocr_results[0] || null,
      created_at: receipt.created_at,
    }));
  }

  async getReceiptById(receiptId: number, userId: string) {
    const receipt = await this.receiptsRepository.findOne({
      where: { id: receiptId, user_id: userId },
      relations: ['items', 'ocr_results', 'validations', 'deductions'],
    });

    if (!receipt) {
      throw new HttpException('Receipt not found', HttpStatus.NOT_FOUND);
    }

    return {
      id: receipt.id,
      store_name: receipt.store_name,
      business_number: receipt.business_number,
      transaction_date: receipt.transaction_date,
      total_amount: receipt.total_amount,
      vat_amount: receipt.vat_amount,
      s3_image_url: receipt.s3_image_url,
      raw_text: receipt.raw_text,
      purchase_purpose: receipt.purchase_purpose,
      items: receipt.items,
      ocr_result: receipt.ocr_results[0] || null,
      validations: receipt.validations,
      deductions: receipt.deductions,
      created_at: receipt.created_at,
    };
  }

  async confirmReceipt(
    receiptId: number,
    userId: string,
    confirmDto: ConfirmReceiptDto,
  ) {
    const receipt = await this.receiptsRepository.findOne({
      where: { id: receiptId, user_id: userId },
      relations: ['ocr_results', 'items'],
    });

    if (!receipt) {
      throw new HttpException('Receipt not found', HttpStatus.NOT_FOUND);
    }

    if (confirmDto.confirmed && confirmDto.corrections) {
      if (confirmDto.corrections.store_name) {
        receipt.store_name = confirmDto.corrections.store_name;
      }
      if (confirmDto.corrections.total_amount) {
        receipt.total_amount = confirmDto.corrections.total_amount;
      }
      if (confirmDto.corrections.items) {
        await this.itemsRepository.delete({ receipt_id: receiptId });

        const items = confirmDto.corrections.items.map((item) =>
          this.itemsRepository.create({
            receipt_id: receiptId,
            item_name: item.item_name,
            price: item.price,
            quantity: item.quantity,
          }),
        );
        await this.itemsRepository.save(items);
      }

      await this.receiptsRepository.save(receipt);
    }

    if (receipt.ocr_results.length > 0) {
      const ocrResult = receipt.ocr_results[0];
      ocrResult.is_user_confirmed = confirmDto.confirmed;
      ocrResult.confirmed_at = (
        confirmDto.confirmed ? new Date() : null
      ) as Date;
      await this.ocrResultsRepository.save(ocrResult);
    }

    return {
      receipt_id: receiptId,
      confirmed: confirmDto.confirmed,
      message: confirmDto.confirmed
        ? 'Receipt confirmed successfully'
        : 'Receipt confirmation cancelled',
    };
  }

  async deleteReceipt(receiptId: number, userId: string) {
    const receipt = await this.receiptsRepository.findOne({
      where: { id: receiptId, user_id: userId },
    });

    if (!receipt) {
      throw new HttpException('Receipt not found', HttpStatus.NOT_FOUND);
    }

    await this.itemsRepository.delete({ receipt_id: receiptId });
    await this.receiptsRepository.delete(receiptId);

    return { message: 'Receipt deleted successfully' };
  }
}
