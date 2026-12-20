import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatOllama } from '@langchain/ollama';
import type { Runnable } from '@langchain/core/runnables';
import type { BaseLanguageModelInput } from '@langchain/core/language_models/base';
import {
  extractionSchema,
  ExtractionBrute,
  normaliserExtraction,
  OffrePreRemplie,
} from './offre-extraction';

const CONSIGNES = `Tu extrais les informations d'une offre de stage.
- titre : l'intitulé du poste, pas le titre de l'annonce.
- entreprise : seulement si le nom est écrit dans l'offre, sinon null.
- competences : noms courts de technologies, sans #.
- ville : une ville uniquement ; null si télétravail complet ou ville absente.
- duree_mois : le nombre de mois écrit dans l'offre, ou null si absent.
- date_limite : format AAAA-MM-JJ, ou null si absente.
- N'invente jamais une information absente de l'offre.`;

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly delaiMs: number;
  private readonly extracteur: Runnable<BaseLanguageModelInput, ExtractionBrute>;

  constructor(config: ConfigService) {
    this.delaiMs = Number(config.get('OLLAMA_TIMEOUT_MS', 120000));
    const modele = new ChatOllama({
      baseUrl: config.get<string>('OLLAMA_BASE_URL', 'http://localhost:11434'),
      model: config.get<string>('OLLAMA_MODEL', 'qwen2.5:7b'),
      temperature: 0,
    });
    this.extracteur = modele.withStructuredOutput(extractionSchema, {
      name: 'extraction_offre',
    });
  }

    async extraireOffre(texte: string): Promise<OffrePreRemplie> {
    let brut: ExtractionBrute;
    try {
      brut = await this.extracteur.invoke(
        [
          ['system', CONSIGNES],
          ['human', texte],
        ],
        { timeout: this.delaiMs },
      );
    } catch (erreur) {
      this.logger.error(`Échec de l'appel au LLM : ${(erreur as Error).message}`);
      throw new ServiceUnavailableException(
        "Le service d'IA est indisponible pour le moment. Réessaie dans un instant ou remplis le formulaire manuellement.",
      );
    }
    return normaliserExtraction(brut, texte);
  }
}