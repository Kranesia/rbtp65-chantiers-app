// Outils partagés des scripts d'import (Node 20+). Lit .env sans dépendance.
import { readFileSync, existsSync } from 'node:fs';
import { createClient } from '@supabase/supabase-js';

export function chargerEnv() {
  if (!existsSync('.env')) return;
  for (const l of readFileSync('.env', 'utf8').split('\n')) {
    const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

export function clientAdmin() {
  chargerEnv();
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !cle) {
    console.error('Renseignez EXPO_PUBLIC_SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans .env');
    process.exit(1);
  }
  return createClient(url, cle, { auth: { persistSession: false } });
}

export async function envoyer(sb, table, lignes, taille = 500) {
  for (let i = 0; i < lignes.length; i += taille) {
    const { error } = await sb.from(table).upsert(lignes.slice(i, i + taille));
    if (error) throw new Error(`${table} : ${error.message}`);
  }
  console.log(`${table} : ${lignes.length} ligne(s) envoyée(s)`);
}

// Mêmes règles que src/lib/calc.ts (gardées en double pour rester en JavaScript pur).
export const PRESTATION = /^(pose|tranchée|décapage)\b/i;
export function kindOfProduct(type, unit) {
  if (['j', 'SEM', 'mois', 'h'].includes(unit)) return 'loc';
  if (type === 'material' && unit === 'Forfait') return 'loc';
  return 'mat';
}
export const texte = (v) => String(v ?? '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
