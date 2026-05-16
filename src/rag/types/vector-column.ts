import { Column } from 'typeorm';

/**
 * pgvector 1536차원 임베딩 컬럼 데코레이터.
 *
 * synchronize: false — TypeORM 스키마 동기화 대상에서 제외한다.
 *   - 개발 환경에서 TypeORM이 이 컬럼을 TEXT로 생성하거나
 *     vector(1536) 컬럼을 TEXT로 되돌리지 않는다.
 *   - 컬럼 생성/타입 변경은 반드시 마이그레이션으로 관리한다:
 *     1747353600000-VectorEmbeddingColumnType
 *
 * - to:   number[] → "[x,y,z,...]" string (DB 삽입용)
 * - from: "[x,y,z,...]" string → number[] (읽기 시 파싱)
 */
export function VectorColumn(): PropertyDecorator {
  return Column({
    type: 'text',
    transformer: {
      to: (value: number[] | null): string | null => {
        if (!value) return null;
        return `[${value.join(',')}]`;
      },
      from: (value: string | null): number[] | null => {
        if (!value) return null;
        return JSON.parse(value) as number[];
      },
    },
  });
}
