import { describe, it, expect } from 'vitest';
import { normaliserExtraction, ExtractionBrute } from './offre-extraction';

// Une "fausse" réponse du LLM, correcte, qu'on modifie dans chaque test
const reponseLLM: ExtractionBrute = {
  titre: 'Stage PFE Développeur',
  entreprise: 'Sofrecom',
  competences: ['Angular', 'Spring Boot'],
  ville: 'Tunis',
  mode: 'presentiel',
  duree_mois: 6,
  date_limite: '2027-01-10',
};

const texte = 'Stage PFE de 6 mois chez Sofrecom à Tunis, en présentiel.';

describe('normaliserExtraction', () => {
  it('renomme les champs vers ceux du modèle Offre et garde le texte comme description', () => {
    const resultat = normaliserExtraction(reponseLLM, texte);
    expect(resultat.type).toBe('presentiel');
    expect(resultat.duree).toBe(6);
    expect(resultat.dateLimite).toBe('2027-01-10');
    expect(resultat.description).toBe(texte);
  });

  it('met la durée à null si elle n’est pas 1, 2 ou 6 mois (cas réel : 4 mois)', () => {
    const resultat = normaliserExtraction({ ...reponseLLM, duree_mois: 4 }, texte);
    expect(resultat.duree).toBeNull();
  });

  it('met la date limite à null si elle n’est pas au format AAAA-MM-JJ', () => {
    const resultat = normaliserExtraction({ ...reponseLLM, date_limite: '10 janvier 2027' }, texte);
    expect(resultat.dateLimite).toBeNull();
  });

  it('nettoie les espaces et supprime les compétences en double', () => {
    const resultat = normaliserExtraction(
      { ...reponseLLM, competences: ['Docker', ' Docker ', 'AWS'] },
      texte,
    );
    expect(resultat.competences).toEqual(['Docker', 'AWS']);
  });

    it('convertit le texte "null" renvoyé par le LLM en vraie valeur null', () => {
    const resultat = normaliserExtraction(
      { ...reponseLLM, entreprise: 'null', ville: ' NULL ' },
      texte,
    );
    expect(resultat.entreprise).toBeNull();
    expect(resultat.ville).toBeNull();
  });

    it('garde la ville et l’entreprise quand elles apparaissent dans le texte', () => {
    const resultat = normaliserExtraction(reponseLLM, texte);
    expect(resultat.entreprise).toBe('Sofrecom');
    expect(resultat.ville).toBe('Tunis');
  });

  it('met à null une ville inventée : "Tunis" n’apparaît pas dans "Tunisia" (cas réel, offre 05)', () => {
    const resultat = normaliserExtraction(
      { ...reponseLLM, ville: 'Tunis' },
      'Medius Tunisia is offering a 6-month internship.',
    );
    expect(resultat.ville).toBeNull();
  });

  it('gère les caractères spéciaux du nom d’entreprise (cas réel : HUBER+SUHNER)', () => {
    const resultat = normaliserExtraction(
      { ...reponseLLM, entreprise: 'HUBER+SUHNER' },
      'HUBER+SUHNER is part of the vital infrastructure.',
    );
    expect(resultat.entreprise).toBe('HUBER+SUHNER');
  });
});