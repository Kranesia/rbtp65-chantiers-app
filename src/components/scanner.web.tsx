// Scanner (site web) : lecteur de codes du navigateur (BarcodeDetector) quand il existe (Chrome, Android) ;
// sinon saisie du code à la main. Sur iPhone, le plus simple : scanner l'étiquette avec l'appareil photo,
// le QR code ouvre directement la fiche de l'article.
import { useEffect, useRef, useState } from 'react';
import { Modal, Text, TextInput, View } from 'react-native';
import { Bouton, C, F, s } from './ui';

type Detecteur = { detect: (src: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

export function Scanner({ visible, onCode, onClose }: { visible: boolean; onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement | null>(null);
  const [etat, setEtat] = useState<'attente' | 'camera' | 'manuel'>('attente');
  const [code, setCode] = useState('');
  useEffect(() => {
    if (!visible) return;
    const BD = (window as unknown as { BarcodeDetector?: new (o: object) => Detecteur }).BarcodeDetector;
    if (!BD || !navigator.mediaDevices?.getUserMedia) { setEtat('manuel'); return; }
    let flux: MediaStream | null = null, fini = false;
    const det = new BD({ formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e'] });
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(async (f) => {
      flux = f; setEtat('camera');
      await new Promise(r => setTimeout(r, 50));
      if (!video.current) return;
      video.current.srcObject = f; await video.current.play().catch(() => {});
      const boucle = async () => {
        if (fini || !video.current) return;
        try { const r = await det.detect(video.current); if (r[0]?.rawValue) { fini = true; onCode(r[0].rawValue); return; } } catch { /* image suivante */ }
        setTimeout(boucle, 250);
      };
      boucle();
    }).catch(() => setEtat('manuel'));
    return () => { fini = true; flux?.getTracks().forEach(t => t.stop()); };
  }, [visible, onCode]);

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: C.bg, padding: 16, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', maxWidth: 640, alignSelf: 'center' }}>
          <Text style={{ fontFamily: F.titre, fontSize: 19, color: C.ink }}>Scanner une étiquette</Text>
          <Bouton petit titre="Fermer" icone="close" onPress={onClose} />
        </View>
        <View style={{ width: '100%', maxWidth: 640, alignSelf: 'center', gap: 12 }}>
          {etat === 'camera' ? (
            <View style={{ borderRadius: 14, overflow: 'hidden', backgroundColor: '#000', aspectRatio: 3 / 4, maxHeight: 520 }}>
              <video ref={video} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            </View>
          ) : null}
          {etat === 'manuel' ? (
            <Text style={{ fontFamily: F.r, fontSize: 15, color: C.mute }}>Ce navigateur ne lit pas les codes. Sur iPhone, ouvrez l'appareil photo et visez le QR code de l'étiquette : il ouvre directement la fiche de l'article. Vous pouvez aussi taper le code-barres ou la référence :</Text>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextInput value={code} onChangeText={setCode} placeholder="Code-barres ou référence" placeholderTextColor={C.faible} style={[s.input, { flex: 1 }]}
              onSubmitEditing={() => code.trim() && onCode(code.trim())} autoCapitalize="none" />
            <Bouton type="principal" titre="Valider" onPress={() => code.trim() && onCode(code.trim())} />
          </View>
        </View>
      </View>
    </Modal>
  );
}
