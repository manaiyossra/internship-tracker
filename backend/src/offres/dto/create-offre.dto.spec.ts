import { describe, it, expect } from 'vitest';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateOffreDto } from './create-offre.dto';

const offreValide = {
  entreprise: 'Sofrecom',
  titre: 'Stage PFE Développeur',
  description: 'Texte complet de l’offre',
  type: 'presentiel',
  duree: 6,
  ville: 'Tunis',
};

async function erreursPour(donnees: object) {
  const dto = plainToInstance(CreateOffreDto, donnees);
  const erreurs = await validate(dto);
  return erreurs.map((e) => e.property);
}

describe('CreateOffreDto', () => {
  it('accepte une offre sans competences ni dateLimite (anciennes offres)', async () => {
    expect(await erreursPour(offreValide)).toEqual([]);
  });

  it('accepte des competences et une date au format AAAA-MM-JJ', async () => {
    const erreurs = await erreursPour({
      ...offreValide,
      competences: ['Angular', 'Kubernetes'],
      dateLimite: '2027-01-10',
    });
    expect(erreurs).toEqual([]);
  });

  it('rejette une date au format texte renvoyée par le LLM', async () => {
    const erreurs = await erreursPour({ ...offreValide, dateLimite: '10 janvier 2027' });
    expect(erreurs).toContain('dateLimite');
  });

    it('rejette des competences qui ne sont pas des chaînes', async () => {
    const erreurs = await erreursPour({ ...offreValide, competences: [123, 456] });
    expect(erreurs).toContain('competences');
  });
});