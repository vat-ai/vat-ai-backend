import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
  CreateDateColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('predictions')
export class Prediction {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @Column()
  user_id: number;

  @Column({ type: 'date' })
  forecast_date: Date;

  @Column({ type: 'float' })
  predicted_tax: number;

  @Column({ default: false })
  anomaly_detected: boolean;

  @CreateDateColumn()
  created_at: Date;
}
