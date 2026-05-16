import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';
import { VectorColumn } from '../types/vector-column';

@Entity('law_embeddings')
export class LawEmbedding {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  source: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'text', nullable: true })
  article: string;

  @VectorColumn()
  embedding: number[];

  @CreateDateColumn()
  created_at: Date;
}
