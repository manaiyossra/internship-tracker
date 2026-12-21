import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ChatOllama } from '@langchain/ollama';
import { Annotation, END, START, StateGraph } from '@langchain/langgraph';
import type { Runnable } from '@langchain/core/runnables';
import type { BaseLanguageModelInput } from '@langchain/core/language_models/base';
import { z } from 'zod';
import {
  ancreeDansTexte,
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

// Question ciblée, posée seulement si l'entreprise n'a pas été trouvée
const QUESTION_ENTREPRISE = `Tu lis une offre de stage. Quel est le nom de l'entreprise qui recrute ?
- Réponds avec le nom exact, tel qu'il est écrit dans l'offre.
- Si aucun nom d'entreprise n'est écrit, réponds null.`;

const entrepriseSchema = z.object({ entreprise: z.string().nullable() });
type ReponseEntreprise = z.infer<typeof entrepriseSchema>;

// L'état partagé entre les nœuds du graphe
const EtatExtraction = Annotation.Root({
  texte: Annotation<string>,
  fiche: Annotation<OffrePreRemplie>,
});
type Etat = typeof EtatExtraction.State;

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly delaiMs: number;
  private readonly extracteur: Runnable<BaseLanguageModelInput, ExtractionBrute>;
  private readonly questionEntreprise: Runnable<BaseLanguageModelInput, Partial<ReponseEntreprise>>;
  private readonly graphe = this.construireGraphe();

  constructor(config: ConfigService) {
    this.delaiMs = Number(config.get('OLLAMA_TIMEOUT_MS', 120000));
    const modele = new ChatOllama({
      baseUrl: config.get<string>('OLLAMA_BASE_URL', 'http://localhost:11434'),
      model: config.get<string>('OLLAMA_MODEL', 'qwen2.5:7b'),
      temperature: 0,
    });
    this.extracteur = modele.withStructuredOutput(extractionSchema, { name: 'extraction_offre' });
    this.questionEntreprise = modele.withStructuredOutput(entrepriseSchema, { name: 'entreprise_offre' });
  }

  // START → extraire → (entreprise trouvée ? END : completerEntreprise → END)
  private construireGraphe() {
    return new StateGraph(EtatExtraction)
      .addNode('extraire', async (etat: Etat) => {
        const brut = await this.extracteur.invoke(
          [
            ['system', CONSIGNES],
            ['human', etat.texte],
          ],
          { timeout: this.delaiMs },
        );
        return { fiche: normaliserExtraction(brut, etat.texte) };
      })
      .addNode('completerEntreprise', async (etat: Etat) => {
        const reponse = await this.questionEntreprise.invoke(
          [
            ['system', QUESTION_ENTREPRISE],
            ['human', etat.texte],
          ],
          { timeout: this.delaiMs },
        );
        // La seconde réponse passe aussi par l'ancrage : un nom inventé est rejeté.
        // "?? null" : si le champ est absent de la réponse, on le traite comme null.
        return { fiche: { ...etat.fiche, entreprise: ancreeDansTexte(reponse.entreprise ?? null, etat.texte) } };
      })
      .addEdge(START, 'extraire')
      .addConditionalEdges(
        'extraire',
        (etat: Etat) => (etat.fiche.entreprise ? END : 'completerEntreprise'),
        ['completerEntreprise', END],
      )
      .addEdge('completerEntreprise', END)
      .compile();
  }

  async extraireOffre(texte: string): Promise<OffrePreRemplie> {
    try {
      const etatFinal = await this.graphe.invoke({ texte });
      return etatFinal.fiche;
    } catch (erreur) {
      this.logger.error(`Échec de l'appel au LLM : ${(erreur as Error).message}`);
      throw new ServiceUnavailableException(
        "Le service d'IA est indisponible pour le moment. Réessaie dans un instant ou remplis le formulaire manuellement.",
      );
    }
  }
}