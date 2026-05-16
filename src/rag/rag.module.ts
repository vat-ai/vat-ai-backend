import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { RagService } from './rag.service';
import { RagController } from './rag.controller';
import { AdminGuard } from './guards/admin.guard';
import { LawEmbedding } from './entities/law-embedding.entity';

@Module({
  imports: [TypeOrmModule.forFeature([LawEmbedding]), ConfigModule],
  controllers: [RagController],
  providers: [RagService, AdminGuard],
  exports: [RagService],
})
export class RagModule {}
