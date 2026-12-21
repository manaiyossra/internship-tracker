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

// Textes que le LLM renvoie parfois au lieu d'une vraie valeur null
const VALEURS_VIDES = ['', 'null', 'none', 'n/a', 'non précisé', 'non spécifié', 'inconnu'];

function texteOuNull(valeur: string | null): string | null {
  const nettoye = valeur?.trim() ?? '';
  return VALEURS_VIDES.includes(nettoye.toLowerCase()) ? null : nettoye;
}

// Minuscules, sans accents, espaces simplifiés : "Tunis - Lac III" et "tunis" deviennent comparables
function pourRecherche(texte: string): string {
  return texte
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ');
}

// Protège les caractères spéciaux des regex (ex. le "+" de "HUBER+SUHNER")
function echapperRegex(texte: string): string {
  return texte.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Vrai si la valeur apparaît comme mot entier : "Tunis" n'est PAS trouvé dans "Tunisia"
function presenteDansTexte(valeur: string, texte: string): boolean {
  const motif = new RegExp(`(?<![a-z0-9])${echapperRegex(pourRecherche(valeur))}(?![a-z0-9])`);
  return motif.test(pourRecherche(texte));
}

// Vérification d'ancrage : une valeur absente du texte source a été inventée -> null
export function ancreeDansTexte(valeur: string | null, texte: string): string | null {
    const nettoye = texteOuNull(valeur);
  return nettoye !== null && presenteDansTexte(nettoye, texte) ? nettoye : null;
}

// Règles métier : aucune IA ici, donc 100 % testable
export function normaliserExtraction(brut: ExtractionBrute, texte: string): OffrePreRemplie {
  const duree = brut.duree_mois;
  const competences = brut.competences
    .map(texteOuNull)
    .filter((c): c is string => c !== null);

  return {
    titre: brut.titre.trim(),
    entreprise: ancreeDansTexte(brut.entreprise, texte),
    description: texte.trim(),
    type: brut.mode,
    duree: duree !== null && DUREES_AUTORISEES.includes(duree) ? duree : null,
    ville: ancreeDansTexte(brut.ville, texte),
    competences: [...new Set(competences)],
    dateLimite: brut.date_limite && FORMAT_DATE.test(brut.date_limite) ? brut.date_limite : null,
  };
}