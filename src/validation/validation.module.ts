import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { ValidationService } from './validation.service';
import { ValidationController } from './validation.controller';
import { Validation } from './entities/validation.entity';
import { Receipt } from '../receipts/entities/receipt.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Validation, Receipt]), ConfigModule],
  controllers: [ValidationController],
  providers: [ValidationService],
  exports: [ValidationService],
})
export class ValidationModule {}
