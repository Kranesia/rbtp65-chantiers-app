// Scanner de QR codes et codes-barres (application iPhone / Android) : appareil photo en plein écran.
import { useState } from 'react';
import { Modal, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Bouton, C, F } from './ui';

export function Scanner({ visible, onCode, onClose }: { visible: boolean; onCode: (code: string) => void; onClose: () => void }) {
  const [perm, demander] = useCameraPermissions();
  const [lu, setLu] = useState(false);
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} onShow={() => setLu(false)}>
      <SafeAreaView style={{ flex: 1, backgroundColor: '#000' }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 14 }}>
          <Text style={{ fontFamily: F.titre, fontSize: 18, color: '#fff' }}>Scanner une étiquette</Text>
          <Bouton petit titre="Fermer" icone="close" onPress={onClose} />
        </View>
        {!perm?.granted ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
            <Text style={{ fontFamily: F.r, fontSize: 16, color: '#fff', textAlign: 'center' }}>L'appareil photo sert à lire le QR code de l'étiquette ou le code-barres du produit.</Text>
            <Bouton type="principal" titre="Autoriser l'appareil photo" onPress={demander} />
          </View>
        ) : (
          <View style={{ flex: 1 }}>
            <CameraView style={{ flex: 1 }} facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr', 'ean13', 'ean8', 'code128', 'code39', 'upc_a', 'upc_e'] }}
              onBarcodeScanned={lu ? undefined : (r) => { setLu(true); onCode(r.data); }} />
            <View pointerEvents="none" style={{ position: 'absolute', top: '30%', left: '15%', right: '15%', aspectRatio: 1, borderWidth: 3, borderColor: C.acc, borderRadius: 18 }} />
            <Text style={{ position: 'absolute', bottom: 30, left: 20, right: 20, textAlign: 'center', fontFamily: F.m, fontSize: 15, color: '#fff' }}>Visez le QR code de l'étiquette ou le code-barres</Text>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}
