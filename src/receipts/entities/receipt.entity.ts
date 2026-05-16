import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
  OneToMany,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Item } from './item.entity';
import { OcrResult } from '../../ocr/entities/ocr-result.entity';
import { Validation } from '../../validation/entities/validation.entity';
import { Deduction } from '../../deduction/entities/deduction.entity';

@Entity('receipts')
export class Receipt {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  user_id: string;

  @Column({ nullable: true })
  store_name: string;

  @Column({ nullable: true })
  business_number: string;

  @Column({ type: 'date', nullable: true })
  transaction_date: Date;

  @Column({ type: 'float', nullable: true })
  total_amount: number;

  @Column({ type: 'float', nullable: true })
  vat_amount: number;

  @Column({ nullable: true })
  s3_image_url: string;

  @Column({ type: 'text', nullable: true })
  raw_text: string;

  @Column({ nullable: true })
  purchase_purpose: string;

  @OneToMany(() => Item, (item) => item.receipt)
  items: Item[];

  @OneToMany(() => OcrResult, (ocr) => ocr.receipt)
  ocr_results: OcrResult[];

  @OneToMany(() => Validation, (validation) => validation.receipt)
  validations: Validation[];

  @OneToMany(() => Deduction, (deduction) => deduction.receipt)
  deductions: Deduction[];

  @CreateDateColumn()
  created_at: Date;
}
