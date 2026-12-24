import { describe, expect, it } from 'vitest';
import { articlePourLigne, etatArticle, saisiePourMouvement, stockBas, valeurTotale, type ArticleStock, type MouvementStock } from './stock';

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
    expect(etatArticle(tuyau, l)).toEqual({ qte: 64, pmp: 11.5, valeur: 736, derniere: '2026-12-12', entrees: 90, sorties: 30 });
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
});
