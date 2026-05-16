import { IsString } from 'class-validator';

export class ValidateBusinessDto {
  @IsString()
  business_number: string;
}
