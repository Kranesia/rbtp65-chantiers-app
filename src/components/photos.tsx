// Champ photos : vignettes, prise de vue, galerie, agrandissement.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Modal, Pressable, Text, View } from 'react-native';
import { enregistrerPhoto, prendrePhoto, urlPhoto } from '../lib/photos';
import { Bouton, C, Ligne, s } from './ui';

export function Vignette({ chemin, taille = 84, onPress }: { chemin: string; taille?: number; onPress?: () => void }) {
  const [url, setUrl] = useState<string | null>();
  useEffect(() => { let ok = true; urlPhoto(chemin).then(u => ok && setUrl(u)).catch(() => ok && setUrl(null)); return () => { ok = false; }; }, [chemin]);
  return (
    <Pressable onPress={onPress} style={{ width: taille, height: taille, borderRadius: 6, overflow: 'hidden', backgroundColor: C.soft, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
      {url ? <Image source={{ uri: url }} style={{ width: taille, height: taille }} resizeMode="cover" accessibilityLabel="Photo" />
        : url === null ? <Text style={{ fontSize: 11, color: C.mute, textAlign: 'center' }}>Photo en attente d'envoi</Text>
          : <ActivityIndicator color={C.acc} />}
    </Pressable>
  );
}

export function Agrandir({ chemin, onClose }: { chemin?: string; onClose: () => void }) {
  const [url, setUrl] = useState<string | null>();
  useEffect(() => { if (chemin) urlPhoto(chemin).then(setUrl).catch(() => setUrl(null)); }, [chemin]);
  return (
    <Modal visible={Boolean(chemin)} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.9)', alignItems: 'center', justifyContent: 'center', padding: 12 }}>
        {url ? <Image source={{ uri: url }} style={{ width: '100%', height: '85%' }} resizeMode="contain" /> : <ActivityIndicator color="#fff" />}
        <Text style={{ color: '#fff', marginTop: 12, fontSize: 16 }}>Toucher pour fermer</Text>
      </Pressable>
    </Modal>
  );
}

export function ChampPhotos({ label, valeur, onChange, dossier, max = 10, aide }: {
  label: string; valeur: string[]; onChange: (v: string[]) => void; dossier: 'bl' | 'rapports' | 'flotte'; max?: number; aide?: string;
}) {
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string>();
  const [grande, setGrande] = useState<string>();
  const [retirer, setRetirer] = useState<string>();

  const ajouter = async (source: 'camera' | 'galerie') => {
    setErreur(undefined); setOccupe(true);
    try {
      const b64 = await prendrePhoto(source);
      if (b64) onChange([...valeur, await enregistrerPhoto(b64, dossier)]);
    } catch (e) { setErreur((e as Error).message || 'Photo impossible.'); }
    finally { setOccupe(false); }
  };

  return (
    <View style={{ gap: 8 }}>
      <Text style={s.label}>{label}</Text>
      {valeur.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {valeur.map(c => (
            <View key={c} style={{ gap: 4, alignItems: 'center' }}>
              <Vignette chemin={c} onPress={() => setGrande(c)} />
              <Pressable onPress={() => { if (retirer === c) { onChange(valeur.filter(x => x !== c)); setRetirer(undefined); } else setRetirer(c); }}>
                <Text style={{ fontSize: 13, color: C.err }}>{retirer === c ? 'Confirmer' : 'Retirer'}</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      {valeur.length < max ? (
        <Ligne>
          <Bouton petit titre={occupe ? 'Photo…' : 'Prendre une photo'} onPress={() => ajouter('camera')} disabled={occupe} />
          <Bouton petit titre="Depuis la galerie" onPress={() => ajouter('galerie')} disabled={occupe} />
        </Ligne>
      ) : null}
      {aide ? <Text style={s.note}>{aide}</Text> : null}
      {erreur ? <Text style={{ color: C.err, fontSize: 14 }}>{erreur}</Text> : null}
      <Agrandir chemin={grande} onClose={() => setGrande(undefined)} />
    </View>
  );
}
