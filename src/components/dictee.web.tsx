// Dictée vocale (site web / application installée) : reconnaissance vocale du navigateur, en français.
// Le texte dicté s'ajoute à la suite de ce qui est déjà écrit. Sans reconnaissance vocale dans le navigateur,
// on explique comment utiliser le micro du clavier du téléphone.
import { useEffect, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { Bouton, C } from './ui';

type Reco = {
  lang: string; continuous: boolean; interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
  start: () => void; stop: () => void;
};
const Classe = (): (new () => Reco) | undefined =>
  typeof window === 'undefined' ? undefined : ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Reco) | undefined;

export { ajouterTexte, phrase } from './dictee-texte';
import { ajouterTexte } from './dictee-texte';

export function BoutonDictee({ valeur, onChange }: { valeur: string; onChange: (v: string) => void }) {
  const [actif, setActif] = useState(false);
  const [aide, setAide] = useState<string>();
  const reco = useRef<Reco | null>(null);
  const base = useRef(valeur);
  useEffect(() => () => reco.current?.stop(), []);

  const demarrer = () => {
    const R = Classe();
    if (!R) { setAide('Dictée non disponible ici : touchez le champ puis le micro 🎤 du clavier du téléphone.'); return; }
    const r = new R();
    r.lang = 'fr-FR'; r.continuous = true; r.interimResults = true;
    base.current = valeur;
    let final = '';
    r.onresult = (e) => {
      let provisoire = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) final += ' ' + t; else provisoire += ' ' + t;
      }
      onChange(ajouterTexte(base.current, final + provisoire));
    };
    r.onerror = (e) => setAide(e.error === 'not-allowed' ? 'Micro refusé : autorisez-le dans les réglages du navigateur.' : 'Dictée interrompue, réessayez.');
    r.onend = () => { setActif(false); reco.current = null; };
    reco.current = r; setAide(undefined); setActif(true);
    try { r.start(); } catch { setActif(false); }
  };
  const arreter = () => { reco.current?.stop(); setActif(false); };

  return (
    <View style={{ gap: 4, alignItems: 'flex-start' }}>
      <Bouton petit type={actif ? 'principal' : 'normal'} titre={actif ? '■ Arrêter la dictée' : '🎤 Dicter'} onPress={actif ? arreter : demarrer} />
      {actif ? <Text style={{ fontSize: 13, color: C.acc }}>Parlez… le texte s'écrit au fur et à mesure.</Text> : null}
      {aide ? <Text style={{ fontSize: 13, color: C.mute }}>{aide}</Text> : null}
    </View>
  );
}
