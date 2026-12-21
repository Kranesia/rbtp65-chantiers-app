// Tracé de signature : chemin SVG recadré au plus près (sans dépendance React Native, testable).
export type TraceSignature = { chemin: string; largeur: number; hauteur: number };

/** Recadre le tracé au plus près (marge de 8 px) pour qu'il occupe toute la case de signature du PDF. */
export function recadrer(traits: string[]): TraceSignature {
  const pts = traits.flatMap(t => [...t.matchAll(/([ML])(-?[\d.]+) (-?[\d.]+)/g)].map(m => [Number(m[2]), Number(m[3])]));
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const m = 8, x0 = Math.min(...xs) - m, y0 = Math.min(...ys) - m;
  const r = (n: number) => Math.round(n * 10) / 10;
  const chemin = traits.map(t => t.replace(/([ML])(-?[\d.]+) (-?[\d.]+)/g, (_, c, x, y) => `${c}${r(Number(x) - x0)} ${r(Number(y) - y0)}`)).join(' ');
  return { chemin, largeur: Math.max(1, Math.round(Math.max(...xs) - x0 + m)), hauteur: Math.max(1, Math.round(Math.max(...ys) - y0 + m)) };
}
