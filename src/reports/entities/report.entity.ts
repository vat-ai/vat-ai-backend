import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export interface SupplierGroup {
  business_number: string;
  store_name: string;
  total_supply_amount: number;
  total_vat: number;
}

@Entity('reports')
export class Report {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  user_id: string;

  @Column({ type: 'date' })
  period_start: Date;

  @Column({ type: 'date' })
  period_end: Date;

  @Column({ default: 'general' })
  report_type: string;

  @Column({ default: false })
  is_user_confirmed: boolean;

  @Column({ nullable: true })
  confirmed_at: Date;

  @Column({ type: 'float' })
  total_output_tax: number;

  @Column({ type: 'float' })
  total_input_tax: number;

  @Column({ type: 'float' })
  final_tax: number;

  @Column({ type: 'jsonb', nullable: true })
  grouped_suppliers: SupplierGroup[];

  @Column({ nullable: true })
  pdf_url: string;

  @CreateDateColumn()
  created_at: Date;
}
