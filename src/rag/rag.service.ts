import { Injectable, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import OpenAI from 'openai';
import { LawEmbedding } from './entities/law-embedding.entity';

interface LawEmbeddingRow {
  id: number;
  source: string;
  content: string;
  article: string;
  created_at: Date;
  distance?: number;
}

@Injectable()
export class RagService {
  private readonly openai: OpenAI;
  private readonly embeddingModel: string;

  constructor(
    private configService: ConfigService,
    private dataSource: DataSource,
  ) {
    this.openai = new OpenAI({
      apiKey: this.configService.get<string>('OPENAI_API_KEY') ?? '',
    });
    this.embeddingModel =
      this.configService.get<string>('EMBEDDING_MODEL') ??
      'text-embedding-3-small';
  }

  private async getEmbedding(text: string): Promise<number[]> {
    try {
      const response = await this.openai.embeddings.create({
        model: this.embeddingModel,
        input: text,
      });

      const embedding = response.data[0]?.embedding;
      if (!embedding) {
        throw new HttpException(
          '임베딩 생성에 실패했습니다.',
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }

      return embedding;
    } catch (error) {
      if (error instanceof HttpException) throw error;
      throw new HttpException(
        `OpenAI 임베딩 API 호출 실패: ${error instanceof Error ? error.message : String(error)}`,
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  async embedLawDocument(
    content: string,
    source: string,
    article: string,
  ): Promise<void> {
    const vector = await this.getEmbedding(content);
    const vectorString = `[${vector.join(',')}]`;

    await this.dataSource.query(
      `INSERT INTO law_embeddings (source, content, article, embedding, created_at)
       VALUES ($1, $2, $3, $4::vector, NOW())`,
      [source, content, article, vectorString],
    );
  }

  async searchRelevantLaws(
    query: string,
    topK: number = 5,
  ): Promise<LawEmbedding[]> {
    const vector = await this.getEmbedding(query);
    const vectorString = `[${vector.join(',')}]`;

    const rows = await this.dataSource.query<LawEmbeddingRow[]>(
      `SELECT id, source, content, article, created_at,
              (embedding <=> $1::vector) AS distance
       FROM law_embeddings
       ORDER BY distance ASC
       LIMIT $2`,
      [vectorString, topK],
    );

    return rows.map((row) => {
      const entity = new LawEmbedding();
      entity.id = row.id;
      entity.source = row.source;
      entity.content = row.content;
      entity.article = row.article;
      entity.created_at = row.created_at;
      return entity;
    });
  }
}
