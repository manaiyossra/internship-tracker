import { Body, Controller, HttpCode, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AiService } from './ai.service';
import { ExtractOffreDto } from './dto/extract-offre.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@ApiTags('ai')
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @ApiBearerAuth()
  @ApiOperation({ summary: "Pré-remplit une offre à partir de son texte (LLM)" })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(200)
  @Post('extract-offre')
  extraireOffre(@Body() dto: ExtractOffreDto) {
    return this.aiService.extraireOffre(dto.texte);
  }
}