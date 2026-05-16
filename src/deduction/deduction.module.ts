import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { DeductionService } from './deduction.service';
import { DeductionController } from './deduction.controller';
import { Deduction } from './entities/deduction.entity';
import { Receipt } from '../receipts/entities/receipt.entity';
import { Validation } from '../validation/entities/validation.entity';
import { RagModule } from '../rag/rag.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Deduction, Receipt, Validation]),
    ConfigModule,
    RagModule,
  ],
  controllers: [DeductionController],
  providers: [DeductionService],
  exports: [DeductionService],
})
export class DeductionModule {}
