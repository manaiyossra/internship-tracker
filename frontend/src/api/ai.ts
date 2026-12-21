import apiClient from './client';
import type { OffrePreRemplie } from '../types';

export async function extraireOffre(texte: string): Promise<OffrePreRemplie> {
  const response = await apiClient.post<OffrePreRemplie>(
    '/ai/extract-offre',
    { texte },
    { timeout: 130_000 }, // le LLM peut mettre jusqu'à ~2 min (le backend coupe à 120 s)
  );
  return response.data;
}