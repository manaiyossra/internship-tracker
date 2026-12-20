import { IsString, IsIn, IsNotEmpty, IsOptional, IsArray, IsDateString } from 'class-validator';

export class CreateOffreDto {
  @IsString()
  @IsNotEmpty()
  entreprise: string;

  @IsString()
  @IsNotEmpty()
  titre: string;

  @IsString()
  @IsNotEmpty()
  description: string;

  @IsIn(['presentiel', 'hybride', 'distanciel'])
  type: string;

  @IsIn([1, 2, 6])
  duree: number;

  @IsString()
  @IsNotEmpty()
  ville: string;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  competences?: string[];

  @IsOptional()
  @IsDateString()
  dateLimite?: string;
}