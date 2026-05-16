import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { InsightsService } from './insights.service';
import { InsightsController } from './insights.controller';
import { Insight } from './entities/insight.entity';
import { Deduction } from '../deduction/entities/deduction.entity';
import { Receipt } from '../receipts/entities/receipt.entity';
import { Prediction } from '../timeseries/entities/prediction.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Insight, Deduction, Receipt, Prediction]),
    ConfigModule,
  ],
  controllers: [InsightsController],
  providers: [InsightsService],
  exports: [InsightsService],
})
export class InsightsModule {}
