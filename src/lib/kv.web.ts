// Stockage clé-valeur du site web installable (écran d'accueil iPhone).
// Les grosses valeurs vont dans IndexedDB (pas de limite de 5 Mo), les petites aussi dans
// localStorage pour pouvoir les relire tout de suite (getItemSync).
const BASE = 'rbtp65-chantiers';
const TABLE = 'kv';
let ouverture: Promise<IDBDatabase> | null = null;

function base(): Promise<IDBDatabase> {
  if (!ouverture) {
    ouverture = new Promise((ok, ko) => {
      const r = indexedDB.open(BASE, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(TABLE);
      r.onsuccess = () => ok(r.result);
      r.onerror = () => ko(r.error);
    });
  }
  return ouverture;
}

async function operation<T>(mode: IDBTransactionMode, f: (t: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await base();
  return new Promise((ok, ko) => {
    const req = f(db.transaction(TABLE, mode).objectStore(TABLE));
    req.onsuccess = () => ok(req.result as T);
    req.onerror = () => ko(req.error);
  });
}

const PETIT = 4000;
const ls = () => (typeof localStorage === 'undefined' ? null : localStorage);

const Storage = {
  async getItem(cle: string): Promise<string | null> {
    try {
      const v = await operation<string | undefined>('readonly', (t) => t.get(cle));
      if (v !== undefined) return v;
    } catch {}
    return ls()?.getItem(cle) ?? null;
  },
  async setItem(cle: string, valeur: string): Promise<void> {
    if (valeur.length <= PETIT) ls()?.setItem(cle, valeur);
    else ls()?.removeItem(cle);
    try { await operation('readwrite', (t) => t.put(valeur, cle)); } catch { if (valeur.length > PETIT) throw new Error('stockage indisponible'); }
  },
  async removeItem(cle: string): Promise<void> {
    ls()?.removeItem(cle);
    try { await operation('readwrite', (t) => t.delete(cle)); } catch {}
  },
  getItemSync(cle: string): string | null {
    return ls()?.getItem(cle) ?? null;
  },
};

export default Storage;
