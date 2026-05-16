import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Receipt } from '../../receipts/entities/receipt.entity';

@Entity('deductions')
export class Deduction {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Receipt)
  @JoinColumn({ name: 'receipt_id' })
  receipt: Receipt;

  @Column()
  receipt_id: number;

  @Column()
  is_deductible: boolean;

  @Column({ type: 'text', nullable: true })
  reason: string;

  @Column({ nullable: true })
  related_law: string;

  @Column({ type: 'float', default: 0 })
  confidence_score: number;

  @Column({ type: 'float', nullable: true })
  applicable_rate: number;

  @Column({ type: 'float', nullable: true })
  deductible_amount: number;

  @CreateDateColumn()
  created_at: Date;
}
