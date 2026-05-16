import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Prediction } from '../../timeseries/entities/prediction.entity';
import { Deduction } from '../../deduction/entities/deduction.entity';

@Entity('insights')
export class Insight {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  user_id: string;

  @ManyToOne(() => Prediction, { nullable: true })
  @JoinColumn({ name: 'prediction_id' })
  prediction: Prediction;

  @Column({ nullable: true })
  prediction_id: number;

  @ManyToOne(() => Deduction, { nullable: true })
  @JoinColumn({ name: 'deduction_id' })
  deduction: Deduction;

  @Column({ nullable: true })
  deduction_id: number;

  @Column({ type: 'text' })
  summary: string;

  @Column({ nullable: true })
  risk_level: string;

  @Column({ type: 'jsonb', nullable: true })
  action_items: string[];

  @CreateDateColumn()
  created_at: Date;
}
