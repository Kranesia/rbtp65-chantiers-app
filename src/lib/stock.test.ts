import { describe, expect, it } from 'vitest';
import { aCommander, enCommande, articlePourCode, emplacements, articlePourLigne, contenuQR, etatArticle, propositionsCommande, qteA, saisiePourMouvement, stockBas, valeurTotale, type ArticleStock, type MouvementStock } from './stock';

const tuyau: ArticleStock = { id: 'a', nom: 'Tuyau PVC CR8 Ø200', unite: 'ml', seuil: 20, actif: true, produit: 'p1' };
const m = (o: Partial<MouvementStock>): MouvementStock => ({ id: Math.random().toString(), article_id: 'a', date: '2026-12-01', type: 'entree', qte: 0, ...o });

describe('stock', () => {
  it('quantité et prix moyen pondéré', () => {
    const l = [
      m({ date: '2026-12-01', qte: 60, pu: 10 }),
      m({ date: '2026-12-05', type: 'sortie', qte: 30, chantier_id: 'c' }),
      m({ date: '2026-12-08', qte: 30, pu: 13 }),        // (30×10 + 30×13) / 60 = 11,50
      m({ date: '2026-12-10', type: 'retour', qte: 6 }),
      m({ date: '2026-12-12', type: 'inventaire', qte: -2, compte: 64 }),
    ];
    expect(etatArticle(tuyau, l)).toEqual({ qte: 64, pmp: 11.5, valeur: 736, derniere: '2026-12-12', entrees: 90, sorties: 30, parEmplacement: { 'Dépôt': 64 } });
    expect(etatArticle(tuyau, l, '2026-12-06').qte).toBe(30);
  });

  it('prix de référence sans entrée chiffrée, ignore les supprimés', () => {
    const a = { ...tuyau, prixRef: 9 };
    expect(etatArticle(a, [m({ qte: 10 }), m({ qte: 5, supprime: true })])).toMatchObject({ qte: 10, pmp: 9, valeur: 90 });
  });

  it('alerte stock bas et valeur totale', () => {
    const l = [m({ qte: 15, pu: 10 }), m({ article_id: 'b', qte: 100, pu: 2 })];
    const b: ArticleStock = { id: 'b', nom: 'Sable', unite: 't', seuil: 10, actif: true };
    expect(stockBas([tuyau, b], l).map(x => x.article.id)).toEqual(['a']);
    expect(valeurTotale([tuyau, b], l)).toBe(350);
  });

  it('crée la saisie du chantier pour une sortie et un retour', () => {
    const s = saisiePourMouvement(m({ id: 'mv', type: 'sortie', qte: 12, chantier_id: 'c', date: '2026-12-15' }), tuyau, 11.5, 'sx');
    expect(s).toMatchObject({ id: 'sx', chantier_id: 'c', type: 'mat', designation: 'Tuyau PVC CR8 Ø200', produit: 'p1', qte: 12, unite: 'ml', pu: 11.5, stock_mouvement: 'mv' });
    expect(saisiePourMouvement(m({ type: 'retour', qte: 3, chantier_id: 'c' }), tuyau, 11.5, 'sy')?.qte).toBe(-3);
    expect(saisiePourMouvement(m({ type: 'entree', qte: 3 }), tuyau, 11.5, 'sz')).toBeNull();
  });

  it('retrouve l\'article d\'une ligne de commande', () => {
    expect(articlePourLigne([tuyau], { designation: 'autre', produit: 'p1' })?.id).toBe('a');
    expect(articlePourLigne([tuyau], { designation: 'tuyau pvc cr8 Ø200' })?.id).toBe('a');
    expect(articlePourLigne([tuyau], { designation: 'Regard 500' })).toBeUndefined();
  });

  it('répartit le stock entre dépôt et camions', () => {
    const l = [m({ qte: 50, pu: 10 }), m({ type: 'transfert', qte: 12, vers: 'veh:v1' }), m({ type: 'sortie', qte: 5, emplacement: 'veh:v1', chantier_id: 'c' }),
      m({ type: 'retour', qte: 2, emplacement: 'veh:v1' })];
    const e = etatArticle(tuyau, l);
    expect(e.qte).toBe(47);
    expect(e.parEmplacement).toEqual({ 'Dépôt': 38, 'veh:v1': 9 });
    expect(qteA(e, 'veh:v2')).toBe(0);
  });

  it('lit les QR codes RBTP65, les codes-barres et les références', () => {
    const a = { ...tuyau, codeBarre: '3 760 123 456 789', ref: 'CR8-200' };
    expect(articlePourCode(contenuQR('a'), [a])?.id).toBe('a');
    expect(articlePourCode('3760123456789', [a])?.id).toBe('a');
    expect(articlePourCode('cr8-200', [a])?.id).toBe('a');
    expect(articlePourCode('inconnu', [a])).toBeUndefined();
  });

  it('propose les commandes par fournisseur', () => {
    const regard: ArticleStock = { id: 'b', nom: 'Regard 500', unite: 'u', seuil: 4, actif: true, fournisseur: 'Frans Bonhomme', qteCommande: 10 };
    const l = [m({ qte: 15, pu: 10, fournisseur: 'Frans Bonhomme' }), m({ article_id: 'b', qte: 3, pu: 85 })];
    const p = propositionsCommande([tuyau, regard], l);
    expect(p).toHaveLength(1);
    expect(p[0].fournisseur).toBe('Frans Bonhomme');
    expect(p[0].lignes.map(x => [x.article.id, x.qte, x.pu])).toEqual([['a', 25, 10], ['b', 10, 85]]);
    expect(p[0].total).toBe(1100);
  });

  it('ne repropose pas un article déjà commandé', () => {
    const scotch: ArticleStock = { id: 's', nom: 'Scotch orange', unite: 'u', seuil: 5, actif: true, produit: 'ps', fournisseur: 'MTP', prixRef: 6.16 };
    const l = [m({ article_id: 's', type: 'inventaire', qte: 3 })];
    const bon = (o: object) => ({ numero: 'BCA-1', chantier_id: null, statut: 'brouillon', lignes: [{ designation: 'Scotch orange', produit: 'ps', qte: 2, kind: 'mat' }], ...o });
    expect(propositionsCommande([scotch], l)[0].lignes[0].qte).toBe(7);
    expect(propositionsCommande([scotch], l, [bon({})])).toEqual([]);           // 3 + 2 = 5 : le seuil est atteint
    expect(enCommande([scotch], [bon({})])).toEqual({ s: { qte: 2, bons: ['BCA-1'] } });
    // bon insuffisant : on ne propose que le complément
    const petit = bon({ statut: 'envoyée', lignes: [{ designation: 'Scotch orange', produit: 'ps', qte: 1, kind: 'mat' }] });
    expect(propositionsCommande([scotch], l, [petit])[0].lignes[0].qte).toBe(6);
    // bons annulés, supprimés, reçus ou destinés à un chantier : ignorés
    for (const o of [{ statut: 'annulée' }, { supprime: true }, { statut: 'livrée' }, { chantier_id: 'c' }, { stockCree: true }]) expect(aCommander([scotch], l, [bon(o)])).toHaveLength(1);
  });

  it('emplacements : dépôt, container, camions et utilitaires (pas les engins)', () => {
    const e = emplacements([{ id: 'p', nom: 'Pelle 6T5', categorie: 'Engin' }, { id: 't', nom: 'Ford Transit', categorie: 'Utilitaire' }, { id: 'c', nom: 'Camion 6x4', categorie: 'Camion' }]);
    expect(e.map(x => x.libelle)).toEqual(['Dépôt', 'Container chantier', 'Camion 6x4', 'Ford Transit']);
  });
});
