import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ConfigService } from '@nestjs/config';
import { AiService } from './ai.service';
import type { OffrePreRemplie } from './offre-extraction';

type Attendu = Record<string, unknown> & { competences?: string[] };

const CHAMPS = ['entreprise', 'ville', 'type', 'duree', 'dateLimite'] as const;
const DOSSIER = join(process.cwd(), 'eval');

// "Tunis - Lac III" et "tunis" doivent correspondre : minuscules, sans accents ni espaces
function normaliser(valeur: string): string {
  return valeur
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9+#.]/g, '');
}

function correspond(attendu: unknown, obtenu: unknown): boolean {
  if (attendu === null) return obtenu === null; // le LLM ne doit rien inventer
  if (Array.isArray(attendu)) return attendu.some((a) => correspond(a, obtenu)); // plusieurs réponses acceptées
  if (typeof attendu === 'number') return obtenu === attendu;
  if (typeof attendu === 'string' && typeof obtenu === 'string') {
    const a = normaliser(attendu);
    const o = normaliser(obtenu);
    return o.length > 0 && (a === o || o.includes(a) || a.includes(o));
  }
  return false;
}

describe.skipIf(!process.env.EVAL_LLM)("Évaluation de l'extraction (vrai LLM)", () => {
  it("mesure la qualité sur le jeu d'offres", async () => {
    const config = { get: (_cle: string, defaut?: unknown) => defaut } as unknown as ConfigService;
    const service = new AiService(config);
    const attendus = JSON.parse(
      readFileSync(join(DOSSIER, 'attendu.json'), 'utf-8'),
    ) as Record<string, Attendu>;

    const lignes: Record<string, string | number>[] = [];
    let champsCorrects = 0;
    let champsEvalues = 0;
    let sommeRappel = 0;
    let nbRappel = 0;
    let tempsTotal = 0;

    for (const id of Object.keys(attendus).sort()) {
      const texte = readFileSync(join(DOSSIER, 'offres', `${id}.txt`), 'utf-8');
      const attendu = attendus[id];

      const debut = Date.now();
      let obtenu: OffrePreRemplie | null = null;
      try {
        obtenu = await service.extraireOffre(texte);
      } catch {
        // une erreur compte comme un échec sur tous les champs
      }
      const secondes = (Date.now() - debut) / 1000;
      tempsTotal += secondes;

      const ligne: Record<string, string | number> = { offre: id, 'temps (s)': Math.round(secondes) };

      for (const champ of CHAMPS) {
        if (!(champ in attendu)) {
          ligne[champ] = '—'; // champ ambigu : non évalué
          continue;
        }
        const bon = obtenu !== null && correspond(attendu[champ], obtenu[champ]);
        champsEvalues++;
        if (bon) champsCorrects++;
        ligne[champ] = bon ? 'OK' : `KO (${JSON.stringify(obtenu?.[champ] ?? null)})`;
      }

      if (attendu.competences?.length) {
        const trouvees = attendu.competences.filter((c) =>
          obtenu?.competences.some((o) => correspond(c, o)),
        );
        sommeRappel += trouvees.length / attendu.competences.length;
        nbRappel++;
        ligne['compétences'] = `${trouvees.length}/${attendu.competences.length}`;
      }

      lignes.push(ligne);
      console.log(`Offre ${id} traitée en ${Math.round(secondes)} s`);
    }

    const resume = {
      champsCorrects: `${champsCorrects}/${champsEvalues}`,
      exactitude: `${Math.round((champsCorrects / champsEvalues) * 100)} %`,
      rappelCompetences: `${Math.round((sommeRappel / nbRappel) * 100)} %`,
      tempsMoyen: `${Math.round(tempsTotal / lignes.length)} s`,
    };

    console.table(lignes);
    console.log(resume);
    writeFileSync(
      join(DOSSIER, 'resultats.json'),
      JSON.stringify({ date: new Date().toISOString(), resume, detail: lignes }, null, 2),
    );

    expect(lignes).toHaveLength(Object.keys(attendus).length);
  }, 30 * 60 * 1000); // 30 minutes maximum : 12 offres × ~50 s
});