import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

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

  @Column({ type: 'text' })
  embedding: string;

  @CreateDateColumn()
  created_at: Date;
}
