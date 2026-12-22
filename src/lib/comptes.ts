// Appels à la fonction serveur « comptes » (gestion des accès, réservée au responsable).
import { supabase } from './supabase';

export type Compte = {
  id: string; email: string; nom: string; role: 'admin' | 'chef' | 'conducteur'; actif: boolean;
  derniereConnexion: string | null; cree: string; moi: boolean;
};

export async function appelComptes<T = { ok: boolean }>(action: string, donnees: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke('comptes', { body: { action, ...donnees } });
  if (error) {
    let message = 'Opération impossible : vérifiez la connexion internet.';
    const reponse = (error as { context?: Response }).context;
    try { const j = await reponse?.json(); if (j?.erreur) message = j.erreur; } catch {}
    throw new Error(message);
  }
  return data as T;
}

// Mot de passe provisoire lisible (sans caractères ambigus), à transmettre au salarié.
export function motDePasseProvisoire() {
  const lettres = 'abcdefghjkmnpqrstuvwxyz', chiffres = '23456789';
  const t = (src: string, n: number) => Array.from({ length: n }, () => src[Math.floor(Math.random() * src.length)]).join('');
  return `${t(lettres, 1).toUpperCase()}${t(lettres, 4)}-${t(chiffres, 4)}`;
}

export const ADRESSE_APPLI = 'https://kranesia.github.io/rbtp65-chantiers-app/';

export const messageAcces = (nom: string, email: string, mdp: string) =>
  `Bonjour ${nom || ''},\nVoici ton accès à l'application Chantiers RBTP65 :\n${ADRESSE_APPLI}\n` +
  `(sur iPhone : ouvrir dans Safari, Partager → Sur l'écran d'accueil)\n\nIdentifiant : ${email}\nMot de passe provisoire : ${mdp}\n` +
  `Pense à le changer dans Réglages → Mon mot de passe.`;
