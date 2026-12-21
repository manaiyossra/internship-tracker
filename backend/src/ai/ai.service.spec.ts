import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { ServiceUnavailableException } from '@nestjs/common';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AiService } from './ai.service';
import type { ExtractionBrute } from './offre-extraction';

const reponseLLM: ExtractionBrute = {
  titre: 'Stage PFE',
  entreprise: 'Vermeg',
  competences: ['React'],
  ville: 'Tunis',
  mode: 'hybride',
  duree_mois: 4,
  date_limite: null,
};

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
    vi.spyOn(service['extracteur'], 'invoke').mockResolvedValue(reponseLLM);

    const resultat = await service.extraireOffre('Stage PFE chez Vermeg à Tunis');

    expect(resultat.entreprise).toBe('Vermeg');
    expect(resultat.duree).toBeNull(); // 4 mois -> null grâce à la normalisation
  });

  it("ne pose pas de question ciblée si l'entreprise est déjà trouvée", async () => {
    vi.spyOn(service['extracteur'], 'invoke').mockResolvedValue(reponseLLM);
    const question = vi.spyOn(service['questionEntreprise'], 'invoke');

    await service.extraireOffre('Stage PFE chez Vermeg à Tunis');

    expect(question).not.toHaveBeenCalled();
  });

  it("pose une question ciblée si l'entreprise manque (cas réel : HUBER+SUHNER)", async () => {
    vi.spyOn(service['extracteur'], 'invoke').mockResolvedValue({ ...reponseLLM, entreprise: null });
    const question = vi
      .spyOn(service['questionEntreprise'], 'invoke')
      .mockResolvedValue({ entreprise: 'HUBER+SUHNER' });

    const resultat = await service.extraireOffre('HUBER+SUHNER recrute un stagiaire à Tunis');

    expect(question).toHaveBeenCalledTimes(1);
    expect(resultat.entreprise).toBe('HUBER+SUHNER');
  });

  it('rejette une entreprise inventée par la question ciblée', async () => {
    vi.spyOn(service['extracteur'], 'invoke').mockResolvedValue({ ...reponseLLM, entreprise: null });
    vi.spyOn(service['questionEntreprise'], 'invoke').mockResolvedValue({ entreprise: 'Google' });

    const resultat = await service.extraireOffre('Une startup recrute un stagiaire à Tunis');

    expect(resultat.entreprise).toBeNull();
  });

  it('renvoie une erreur 503 si le LLM est indisponible', async () => {
    vi.spyOn(service['extracteur'], 'invoke').mockRejectedValue(new Error('fetch failed'));

    await expect(service.extraireOffre('Une offre')).rejects.toThrow(ServiceUnavailableException);
  });
});