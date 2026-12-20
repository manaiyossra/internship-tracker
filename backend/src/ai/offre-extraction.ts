import { z } from 'zod';

// Forme imposée au LLM (équivalent du "format" de requete.json)
export const extractionSchema = z.object({
  titre: z.string(),
  entreprise: z.string().nullable(),
  competences: z.array(z.string()),
  ville: z.string().nullable(),
  mode: z.enum(['presentiel', 'hybride', 'distanciel']),
  duree_mois: z.number().int().nullable(),
  date_limite: z.string().nullable(),
});

export type ExtractionBrute = z.infer<typeof extractionSchema>;

// Ce que reçoit le formulaire admin (noms alignés sur ton modèle Offre)
export interface OffrePreRemplie {
  titre: string;
  entreprise: string | null;
  description: string;
  type: 'presentiel' | 'hybride' | 'distanciel';
  duree: number | null;
  ville: string | null;
  competences: string[];
  dateLimite: string | null;
}

const DUREES_AUTORISEES = [1, 2, 6];
const FORMAT_DATE = /^\d{4}-\d{2}-\d{2}$/;

// Règles métier : aucune IA ici, donc 100 % testable
export function normaliserExtraction(brut: ExtractionBrute, texte: string): OffrePreRemplie {
  const duree = brut.duree_mois;
  return {
    titre: brut.titre.trim(),
    entreprise: brut.entreprise?.trim() || null,
    description: texte.trim(),
    type: brut.mode,
    duree: duree !== null && DUREES_AUTORISEES.includes(duree) ? duree : null,
    ville: brut.ville?.trim() || null,
    competences: [...new Set(brut.competences.map((c) => c.trim()).filter(Boolean))],
    dateLimite: brut.date_limite && FORMAT_DATE.test(brut.date_limite) ? brut.date_limite : null,
  };
}