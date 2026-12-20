import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsNotEmpty, MaxLength } from 'class-validator';

export class ExtractOffreDto {
  @ApiProperty({
    description: "Texte complet de l'offre, copié par l'admin",
    example: 'Stage PFE de 4 mois chez Sofrecom à Tunis, en présentiel. Stack : Angular, Spring Boot.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(10000)
  texte: string;
}