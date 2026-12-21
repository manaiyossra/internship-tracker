import { useState, useEffect, type FormEvent } from 'react';
import { isAxiosError } from 'axios';
import Navbar from '../components/Navbar';
import { getOffres, createOffre, updateOffre, deleteOffre, type OffreInput } from '../api/offres';
import { extraireOffre } from '../api/ai';
import type { Offre, OffreType } from '../types';

const emptyForm: OffreInput = {
  entreprise: '',
  titre: '',
  description: '',
  type: 'presentiel',
  duree: 1,
  ville: '',
};

// Message renvoyé par le backend (y compris le 503 de l'IA), sinon message générique
function messageErreur(err: unknown): string {
  if (isAxiosError(err) && err.response?.data?.message) {
    const msg = err.response.data.message;
    return Array.isArray(msg) ? msg.join(', ') : msg;
  }
  return 'Une erreur est survenue.';
}

export default function AdminOffresPage() {
  const [offres, setOffres] = useState<Offre[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [form, setForm] = useState<OffreInput>(emptyForm);
  const [competencesTexte, setCompetencesTexte] = useState('');
  const [dateLimite, setDateLimite] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);

  // Partie IA
  const [texteOffre, setTexteOffre] = useState('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [aVerifier, setAVerifier] = useState<string[]>([]);

  useEffect(() => {
    loadOffres();
  }, []);

  async function loadOffres() {
    setIsLoading(true);
    try {
      const response = await getOffres({ limit: 100 });
      setOffres(response.data);
    } finally {
      setIsLoading(false);
    }
  }

  function resetChampsSupplementaires() {
    setCompetencesTexte('');
    setDateLimite('');
    setTexteOffre('');
    setAVerifier([]);
  }

  function startCreate() {
    setForm(emptyForm);
    resetChampsSupplementaires();
    setEditingId(null);
    setError(null);
    setShowForm(true);
  }

  function startEdit(offre: Offre) {
    setForm({
      entreprise: offre.entreprise,
      titre: offre.titre,
      description: offre.description,
      type: offre.type,
      duree: offre.duree,
      ville: offre.ville,
    });
    resetChampsSupplementaires();
    setCompetencesTexte((offre.competences ?? []).join(', '));
    setDateLimite(offre.dateLimite ? offre.dateLimite.slice(0, 10) : '');
    setEditingId(offre._id);
    setError(null);
    setShowForm(true);
  }

  async function handleExtract() {
    setIsExtracting(true);
    setError(null);
    setAVerifier([]);
    try {
      const fiche = await extraireOffre(texteOffre);
      setForm({
        entreprise: fiche.entreprise ?? '',
        titre: fiche.titre,
        description: fiche.description,
        type: fiche.type,
        duree: fiche.duree ?? form.duree,
        ville: fiche.ville ?? '',
      });
      setCompetencesTexte(fiche.competences.join(', '));
      setDateLimite(fiche.dateLimite ?? '');

      // Champs que l'IA n'a pas pu remplir : l'admin doit les vérifier
      const manquants: string[] = [];
      if (!fiche.entreprise) manquants.push('entreprise');
      if (!fiche.ville) manquants.push('ville');
      if (fiche.duree === null) manquants.push('durée');
      if (!fiche.dateLimite) manquants.push('date limite');
      setAVerifier(manquants);
    } catch (err) {
      setError(messageErreur(err));
    } finally {
      setIsExtracting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);

    const competences = competencesTexte
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const payload: OffreInput = {
      ...form,
      ...(competences.length > 0 && { competences }),
      ...(dateLimite && { dateLimite }),
    };

    try {
      if (editingId) {
        await updateOffre(editingId, payload);
      } else {
        await createOffre(payload);
      }
      setShowForm(false);
      await loadOffres();
    } catch (err) {
      setError(messageErreur(err));
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('Supprimer cette offre ? Cette action est irréversible.')) return;
    await deleteOffre(id);
    await loadOffres();
  }

  return (
    <div className="min-h-screen bg-gray-100">
      <Navbar />
      <div className="px-8 pb-8">
        <div className="flex justify-between items-center mb-6 max-w-3xl mx-auto">
          <h1 className="text-2xl font-bold">Gérer les offres</h1>
          <button onClick={startCreate} className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
            + Nouvelle offre
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleSubmit} className="bg-white rounded-lg shadow-sm p-6 max-w-3xl mx-auto mb-6">
            <h2 className="text-lg font-semibold mb-4">{editingId ? "Modifier l'offre" : 'Nouvelle offre'}</h2>

            {error && (
              <div className="bg-red-100 text-red-700 px-4 py-2 rounded mb-4 text-sm">{error}</div>
            )}

            {!editingId && (
              <div className="bg-blue-50 border border-blue-200 rounded p-4 mb-6">
                <label htmlFor="texteOffre" className="block mb-1 text-sm font-medium text-gray-700">
                  Coller le texte d'une offre (optionnel)
                </label>
                <textarea id="texteOffre" value={texteOffre} rows={5}
                  onChange={(e) => setTexteOffre(e.target.value)}
                  placeholder="Collez ici une offre copiée depuis LinkedIn, Indeed, un email..."
                  className="w-full border border-gray-300 rounded px-3 py-2 mb-3" />
                <button type="button" onClick={handleExtract}
                  disabled={isExtracting || texteOffre.trim() === ''}
                  className="bg-indigo-600 text-white px-4 py-2 rounded hover:bg-indigo-700 disabled:opacity-50">
                  {isExtracting ? 'Analyse en cours… (jusqu’à 1 min)' : 'Pré-remplir avec l’IA'}
                </button>
                {aVerifier.length > 0 && (
                  <p role="status" className="mt-3 text-sm text-amber-800">
                    Formulaire pré-rempli. À vérifier ou compléter : {aVerifier.join(', ')}.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 mb-4">
              <div>
                <label htmlFor="entreprise" className="block mb-1 text-sm font-medium text-gray-700">Entreprise</label>
                <input id="entreprise" type="text" required value={form.entreprise}
                  onChange={(e) => setForm({ ...form, entreprise: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2" />
              </div>
              <div>
                <label htmlFor="titre" className="block mb-1 text-sm font-medium text-gray-700">Titre</label>
                <input id="titre" type="text" required value={form.titre}
                  onChange={(e) => setForm({ ...form, titre: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2" />
              </div>
            </div>

            <label htmlFor="description" className="block mb-1 text-sm font-medium text-gray-700">Description</label>
            <textarea id="description" required value={form.description} rows={4}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full border border-gray-300 rounded px-3 py-2 mb-4" />

            <div className="grid grid-cols-3 gap-4 mb-4">
              <div>
                <label htmlFor="type" className="block mb-1 text-sm font-medium text-gray-700">Type</label>
                <select id="type" value={form.type}
                  onChange={(e) => setForm({ ...form, type: e.target.value as OffreType })}
                  className="w-full border border-gray-300 rounded px-3 py-2">
                  <option value="presentiel">Présentiel</option>
                  <option value="hybride">Hybride</option>
                  <option value="distanciel">Distanciel</option>
                </select>
              </div>
              <div>
                <label htmlFor="duree" className="block mb-1 text-sm font-medium text-gray-700">Durée (mois)</label>
                <select id="duree" value={form.duree}
                  onChange={(e) => setForm({ ...form, duree: Number(e.target.value) })}
                  className="w-full border border-gray-300 rounded px-3 py-2">
                  <option value={1}>1 mois</option>
                  <option value={2}>2 mois</option>
                  <option value={6}>6 mois</option>
                </select>
              </div>
              <div>
                <label htmlFor="ville" className="block mb-1 text-sm font-medium text-gray-700">Ville</label>
                <input id="ville" type="text" required value={form.ville}
                  onChange={(e) => setForm({ ...form, ville: e.target.value })}
                  className="w-full border border-gray-300 rounded px-3 py-2" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-6">
              <div>
                <label htmlFor="competences" className="block mb-1 text-sm font-medium text-gray-700">
                  Compétences (séparées par des virgules)
                </label>
                <input id="competences" type="text" value={competencesTexte}
                  onChange={(e) => setCompetencesTexte(e.target.value)}
                  placeholder="React, Docker, AWS"
                  className="w-full border border-gray-300 rounded px-3 py-2" />
              </div>
              <div>
                <label htmlFor="dateLimite" className="block mb-1 text-sm font-medium text-gray-700">Date limite</label>
                <input id="dateLimite" type="date" value={dateLimite}
                  onChange={(e) => setDateLimite(e.target.value)}
                  className="w-full border border-gray-300 rounded px-3 py-2" />
              </div>
            </div>

            <div className="flex gap-3">
              <button type="submit" disabled={isSubmitting || isExtracting}
                className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700 disabled:opacity-50">
                {isSubmitting ? 'Enregistrement...' : editingId ? 'Modifier' : 'Créer'}
              </button>
              <button type="button" onClick={() => setShowForm(false)}
                className="bg-gray-200 text-gray-700 px-4 py-2 rounded hover:bg-gray-300">
                Annuler
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <p className="text-gray-600">Chargement...</p>
        ) : (
          <div className="grid gap-4 max-w-3xl mx-auto">
            {offres.map((offre) => (
              <div key={offre._id} className="bg-white p-4 rounded-lg shadow-sm flex justify-between items-center">
                <div>
                  <h2 className="text-lg font-semibold">{offre.titre}</h2>
                  <p className="text-gray-700">{offre.entreprise} — {offre.ville}</p>
                  <p className="text-sm text-gray-500">{offre.type} · {offre.duree} mois</p>
                </div>
                <div className="flex gap-2">
                  <button onClick={() => startEdit(offre)} className="bg-gray-200 text-gray-700 px-3 py-1 rounded hover:bg-gray-300 text-sm">
                    Modifier
                  </button>
                  <button onClick={() => handleDelete(offre._id)} className="bg-red-600 text-white px-3 py-1 rounded hover:bg-red-700 text-sm">
                    Supprimer
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}