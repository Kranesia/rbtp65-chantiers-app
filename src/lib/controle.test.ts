import { describe, expect, it } from 'vitest';
import type { Saisie } from './calc';
import type { Commande } from './commande';
import { cleFournisseur, controleFactures, type Facture } from './controle';

const connus = [{ id: 'cnt_carr', nom: 'CARRIERES DANIEL' }, { id: 'cnt_lox', nom: 'LOXAM LOURDES' }, { id: 'cnt_banque', nom: 'BANQUE POPULAIRE' }];
const mat = (o: Partial<Saisie>): Saisie => ({ id: Math.random().toString(), chantier_id: 'c', type: 'mat', date: '2026-11-10', fournisseur: 'Carrières Daniel', qte: 100, pu: 10, ...o });
const fac = (o: Partial<Facture>): Facture => ({ id: Math.random().toString(), fournisseur: 'CARRIERES DANIEL', fournisseur_id: 'cnt_carr', date: '2026-11-30', ht: 1000, type: 'invoice', ...o });

describe('contrôle des factures', () => {
  it('retrouve le fournisseur par le nom', () => {
    expect(cleFournisseur('Carrières Daniel SARL', null, connus)).toBe('cnt_carr');
    expect(cleFournisseur('Loxam', null, connus)).toBe('cnt_lox');
    expect(cleFournisseur('Inconnu', null, connus)).toBe('nom:inconnu');
  });

  it('conforme, écart, sans trace, non facturé, ignore les frais généraux', () => {
    const r = controleFactures(
      [fac({}), fac({ id: 'f2', fournisseur: 'LOXAM LOURDES', fournisseur_id: 'cnt_lox', ht: 900 }), fac({ fournisseur: 'BANQUE POPULAIRE', fournisseur_id: 'cnt_banque', ht: 53 }),
       fac({ date: '2026-12-15', ht: 400 })],
      [], [mat({}), mat({ type: 'loc', fournisseur: undefined, loueur: 'Loxam', duree: 2, pu: 250, qte: undefined }), mat({ date: '2026-10-05', qte: 20 })],
      connus, '2026-12-22');
    const k = (m: string, c: string) => r.find(x => x.mois === m && x.cle === c);
    expect(k('2026-11', 'cnt_carr')?.etat).toBe('ok');
    expect(k('2026-11', 'cnt_lox')).toMatchObject({ etat: 'ecart', facture: 900, attendu: 500, ecart: 400 });
    expect(k('2026-12', 'cnt_carr')?.etat).toBe('sans_trace');
    expect(k('2026-10', 'cnt_carr')).toMatchObject({ etat: 'non_facture', attendu: 200 });
    expect(r.some(x => x.cle === 'cnt_banque')).toBe(false);
  });

  it("ne compte pas deux fois un bon de commande repris en saisies, et signale les doublons", () => {
    const c = (o: Partial<Commande>): Commande => ({ id: 'b', numero: 'BCA1', chantier_id: 'c', date: '2026-11-03', fournisseur: { id: 'cnt_carr', nom: 'CARRIERES DANIEL' },
      livraison: { mode: 'chantier' }, lignes: [{ designation: 'Grave', qte: 50, unite: 't', pu: 10 }], statut: 'livrée', ...o });
    const r = controleFactures([fac({ doublon: true })], [c({ saisiesCreees: true }), c({ id: 'b2', statut: 'envoyée' })], [mat({})], connus, '2026-12-22');
    expect(r[0]).toMatchObject({ attendu: 1500, etat: 'doublon' });
  });

  it('compte les entrées au dépôt et ignore les sorties de stock', () => {
    const r = controleFactures([fac({ ht: 500 })], [], [mat({ stock_mouvement: 'mv', fournisseur: 'Stock dépôt RBTP65' })], connus, '2026-12-22', undefined, undefined,
      [{ id: 'e', article_id: 'a', date: '2026-11-12', type: 'entree', qte: 50, pu: 10, fournisseur: 'Carrières Daniel' }]);
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ cle: 'cnt_carr', attendu: 500, facture: 500, etat: 'ok' });
  });
});
