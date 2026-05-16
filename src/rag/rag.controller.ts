import { Controller, Post, Body, UseGuards } from '@nestjs/common';
import { RagService } from './rag.service';
import { EmbedLawDocumentDto, SearchRagDto } from './dto/rag-query.dto';
import { AdminGuard } from './guards/admin.guard';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';

@Controller('rag')
export class RagController {
  constructor(private readonly ragService: RagService) {}

  @Post('embed')
  @UseGuards(AdminGuard)
  async embedLawDocument(@Body() dto: EmbedLawDocumentDto) {
    await this.ragService.embedLawDocument(
      dto.content,
      dto.source,
      dto.article ?? '',
    );
    return { message: '법령 임베딩이 저장되었습니다.' };
  }

  @Post('search')
  @UseGuards(JwtAuthGuard)
  searchRelevantLaws(@Body() dto: SearchRagDto) {
    return this.ragService.searchRelevantLaws(dto.query, dto.top_k ?? 5);
  }
}
