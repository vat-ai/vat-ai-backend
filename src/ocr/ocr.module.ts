import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { OcrService } from './ocr.service';
import { OcrResult } from './entities/ocr-result.entity';

@Module({
  imports: [ConfigModule, TypeOrmModule.forFeature([OcrResult])],
  providers: [OcrService],
  exports: [OcrService],
})
export class OcrModule {}
