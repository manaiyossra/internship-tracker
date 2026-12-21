import { Test, TestingModule } from '@nestjs/testing';
import { ServiceUnavailableException } from '@nestjs/common';
import { vi } from 'vitest';
import { ConfigService } from '@nestjs/config';
import { AiService } from './ai.service';

describe('AiService', () => {
  let service: AiService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AiService,
        { provide: ConfigService, useValue: { get: (_cle: string, defaut: string) => defaut } },
      ],
    }).compile();

    service = module.get<AiService>(AiService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

    it('renvoie une offre normalisée quand le LLM répond', async () => {
    vi.spyOn(service['extracteur'], 'invoke').mockResolvedValue({
      titre: 'Stage PFE',
      entreprise: 'Vermeg',
      competences: ['React'],
      ville: 'Tunis',
      mode: 'hybride',
      duree_mois: 4,
      date_limite: null,
    });

    const resultat = await service.extraireOffre('Stage PFE chez Vermeg à Tunis');
    
    expect(resultat.entreprise).toBe('Vermeg');
    expect(resultat.duree).toBeNull(); // 4 mois -> null grâce à la normalisation
  });

  it('renvoie une erreur 503 si le LLM est indisponible', async () => {
    vi.spyOn(service['extracteur'], 'invoke').mockRejectedValue(new Error('fetch failed'));

    await expect(service.extraireOffre('Une offre')).rejects.toThrow(ServiceUnavailableException);
  });
});