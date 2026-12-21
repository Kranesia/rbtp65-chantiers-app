import { describe, expect, it } from 'vitest';
import { recadrer } from '../lib/trace';

describe('signature', () => {
  it('recadre le tracé au plus près', () => {
    const t = recadrer(['M100 200 L150 220 L200 180', 'M120 230 L121 231']);
    expect(t).toEqual({ chemin: 'M8 28 L58 48 L108 8 M28 58 L29 59', largeur: 116, hauteur: 67 });
  });
});
