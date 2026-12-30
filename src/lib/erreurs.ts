// Signalement des erreurs de l'application dans Supabase (journal_erreurs), une seule fois par erreur et par session.
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from './supabase';

const dejaSignale = new Set<string>();

/**
 * Site : après une mise à jour, un onglet resté ouvert cherche les fichiers de l'ancienne version, qui n'existent plus.
 * On recharge la page une fois (pas en boucle, pas hors ligne) pour passer à la nouvelle version.
 */
export function rechargerSiAncienneVersion(erreur: unknown): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !navigator.onLine) return false;
  const m = erreur instanceof Error ? erreur.message : String(erreur ?? '');
  if (!/Loading module .+ failed|dynamically imported module|Importing a module script failed|ChunkLoadError/i.test(m)) return false;
  try {
    if (Date.now() - Number(sessionStorage.getItem('recharge-version') ?? 0) < 60000) return false;
    sessionStorage.setItem('recharge-version', String(Date.now()));
  } catch { return false; }
  window.location.reload();
  return true;
}

export async function signalerErreur(erreur: unknown, ecran?: string) {
  if (rechargerSiAncienneVersion(erreur)) return;
  try {
    const e = erreur instanceof Error ? erreur : new Error(String(erreur));
    const cle = `${ecran ?? ''}|${e.message}`;
    if (dejaSignale.has(cle) || dejaSignale.size > 20) return;
    dejaSignale.add(cle);
    const { data } = await supabase.auth.getSession();
    if (!data.session) return;
    await supabase.from('journal_erreurs').insert({
      user_id: data.session.user.id,
      ecran: ecran ?? (Platform.OS === 'web' && typeof location !== 'undefined' ? location.pathname + location.search : null),
      message: e.message.slice(0, 1000),
      pile: (e.stack ?? '').slice(0, 4000),
      plateforme: `${Platform.OS} ${String(Platform.Version ?? '')}`.trim(),
      version: String(Constants.expoConfig?.version ?? '') + (Constants.expoConfig?.runtimeVersion ? ` (${typeof Constants.expoConfig.runtimeVersion === 'string' ? Constants.expoConfig.runtimeVersion : 'store'})` : ''),
    });
  } catch { /* le signalement ne doit jamais faire planter l'application */ }
}

/** Erreurs non rattrapées (hors affichage d'un écran) : web et téléphone. */
export function ecouterErreursGlobales() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    window.addEventListener('error', (ev) => signalerErreur(ev.error ?? ev.message));
    window.addEventListener('unhandledrejection', (ev) => signalerErreur((ev as PromiseRejectionEvent).reason));
    return;
  }
  const g = globalThis as unknown as { ErrorUtils?: { getGlobalHandler: () => (e: unknown, fatal?: boolean) => void; setGlobalHandler: (h: (e: unknown, fatal?: boolean) => void) => void } };
  const eu = g.ErrorUtils;
  if (!eu) return;
  const avant = eu.getGlobalHandler();
  eu.setGlobalHandler((e, fatal) => { signalerErreur(e); avant(e, fatal); });
}
