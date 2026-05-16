import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { Receipt } from '../../receipts/entities/receipt.entity';

@Entity('validations')
export class Validation {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Receipt)
  @JoinColumn({ name: 'receipt_id' })
  receipt: Receipt;

  @Column()
  receipt_id: number;

  @Column()
  is_valid: boolean;

  @Column({ nullable: true })
  status: string;

  @Column({ type: 'text', nullable: true })
  api_response: string;

  @CreateDateColumn()
  created_at: Date;
}
