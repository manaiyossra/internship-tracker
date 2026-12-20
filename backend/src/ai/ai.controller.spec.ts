import { Test, TestingModule } from '@nestjs/testing';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';

describe('AiController', () => {
  let controller: AiController;
  const aiServiceMock = { extraireOffre: vi.fn() };

  beforeEach(async () => {
    vi.clearAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [AiController],
      providers: [{ provide: AiService, useValue: aiServiceMock }],
    }).compile();

    controller = module.get<AiController>(AiController);
  });

  it('transmet le texte au service et renvoie la fiche pré-remplie', async () => {
    const fiche = { titre: 'Stage PFE', duree: 6 };
    aiServiceMock.extraireOffre.mockResolvedValue(fiche);

    const resultat = await controller.extraireOffre({ texte: 'Une offre' });

    expect(aiServiceMock.extraireOffre).toHaveBeenCalledWith('Une offre');
    expect(resultat).toEqual(fiche);
  });
});