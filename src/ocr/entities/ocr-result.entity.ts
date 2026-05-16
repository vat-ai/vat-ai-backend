import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  OneToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Receipt } from '../../receipts/entities/receipt.entity';

@Entity('ocr_results')
export class OcrResult {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToOne(() => Receipt)
  @JoinColumn({ name: 'receipt_id' })
  receipt: Receipt;

  @Column()
  receipt_id: number;

  @Column({ type: 'jsonb' })
  extracted_json: object;

  @Column({ type: 'float', default: 0 })
  confidence_score: number;

  @Column({ default: false })
  is_user_confirmed: boolean;

  @Column({ nullable: true })
  confirmed_at: Date;

  @CreateDateColumn()
  created_at: Date;
}
