import { IsString, IsOptional, IsInt, Min, Max } from 'class-validator';
import { Type } from 'class-transformer';

export class EmbedLawDocumentDto {
  @IsString()
  content: string;

  @IsString()
  source: string;

  @IsString()
  @IsOptional()
  article?: string;
}

export class SearchRagDto {
  @IsString()
  query: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  @Type(() => Number)
  top_k?: number;
}
