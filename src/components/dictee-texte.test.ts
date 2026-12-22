import { describe, expect, it } from 'vitest';
import { ajouterTexte } from './dictee-texte';

describe('dictée', () => {
  it('ajoute une phrase propre à la suite', () => {
    expect(ajouterTexte('', ' décapage de 120 mètres carrés ')).toBe('Décapage de 120 mètres carrés.');
    expect(ajouterTexte('Pose géotextile.', 'reprise demain?')).toBe('Pose géotextile. Reprise demain?');
    expect(ajouterTexte('Rien', '  ')).toBe('Rien');
  });
});
