// Requêtes SQL sur la base Supabase via l'API de gestion (le jeton est ajouté par le proxy de la session Claude).
import { writeFileSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';

export const PROJET = 'pfxaslhjaxwyyzvsurmi';

export function sql(requete) {
  const f = join(tmpdir(), `sql-${process.pid}-${Date.now()}.json`);
  writeFileSync(f, JSON.stringify({ query: requete }));
  try {
    const out = execFileSync('curl', ['-s', '-m', '60', '-X', 'POST', `https://api.supabase.com/v1/projects/${PROJET}/database/query`,
      '-H', 'Content-Type: application/json', '--data-binary', `@${f}`], { encoding: 'utf8' });
    const r = JSON.parse(out);
    if (!Array.isArray(r)) throw new Error('Supabase : ' + out.slice(0, 300));
    return r;
  } finally { unlinkSync(f); }
}
export const q = (v) => (v == null ? 'null' : typeof v === 'number' ? String(v) : `'${String(v).replace(/'/g, "''")}'`);
