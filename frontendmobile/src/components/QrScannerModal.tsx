import { CameraView, useCameraPermissions } from 'expo-camera';
import { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

type Props = {
  visible: boolean;
  onClose: () => void;
  onScanned: (code: string) => void;
};

const DEMO_QR_CODES = ['VOYBUS:BUS-01', 'VOYBUS:BUS-02', 'VOYBUS:BUS-03', 'VOYBUS:BUS-04'];

export function QrScannerModal({ visible, onClose, onScanned }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [permission, requestPermission] = useCameraPermissions();
  const [locked, setLocked] = useState(false);

  const handleBarcode = ({ data }: { data: string }) => {
    if (locked || !data) return;
    setLocked(true);
    onScanned(data);
    setTimeout(() => setLocked(false), 800);
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Escanear QR del vehículo</Text>
          <Pressable style={styles.closeBtn} onPress={onClose}>
            <Text style={styles.closeText}>Cerrar</Text>
          </Pressable>
        </View>

        {Platform.OS === 'web' ? (
          <View style={styles.webBox}>
            <Text style={styles.infoTitle}>Simulador de QR (modo navegador)</Text>
            <Text style={styles.infoText}>
              En celular se abre la cámara automáticamente. En navegador puedes simular la lectura
              de un código QR instalado en el bus:
            </Text>
            <View style={styles.demoGrid}>
              {DEMO_QR_CODES.map((qr) => (
                <Pressable
                  key={qr}
                  style={styles.demoBtn}
                  onPress={() => onScanned(qr)}
                >
                  <Text style={styles.demoBtnText}>{qr}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : !permission ? (
          <View style={styles.center}>
            <Text style={styles.infoText}>Comprobando permiso de cámara...</Text>
          </View>
        ) : !permission.granted ? (
          <View style={styles.center}>
            <Text style={styles.infoText}>
              Necesitamos acceso a la cámara para escanear el código QR del bus.
            </Text>
            <Pressable style={styles.primaryBtn} onPress={requestPermission}>
              <Text style={styles.primaryBtnText}>Permitir cámara</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.cameraWrap}>
            <CameraView
              style={styles.camera}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
              onBarcodeScanned={handleBarcode}
            />
            <View style={styles.overlay}>
              <View style={styles.frame} />
              <Text style={styles.overlayText}>Apunta al código QR dentro del vehículo</Text>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, paddingTop: 48 },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 20,
      paddingBottom: 14,
      borderBottomWidth: 1,
      borderBottomColor: colors.secondary,
    },
    title: { fontSize: 18, fontWeight: '700', color: colors.text },
    closeBtn: {
      backgroundColor: colors.secondary,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
    },
    closeText: { color: colors.text, fontWeight: '700', fontSize: 13 },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
      gap: 14,
    },
    webBox: { flex: 1, padding: 24, gap: 14, justifyContent: 'center' },
    infoTitle: { fontSize: 18, fontWeight: '700', color: colors.primary },
    infoText: { fontSize: 14, color: colors.text, textAlign: 'center' },
    demoGrid: { gap: 10, marginTop: 8 },
    demoBtn: {
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.primary,
      padding: 14,
      borderRadius: 10,
      alignItems: 'center',
    },
    demoBtnText: { color: colors.primary, fontWeight: '700', fontSize: 15 },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 10,
    },
    primaryBtnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
    cameraWrap: { flex: 1, position: 'relative' },
    camera: { flex: 1 },
    overlay: {
      position: 'absolute',
      inset: 0,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 16,
      backgroundColor: 'rgba(0,0,0,0.35)',
    },
    frame: {
      width: 230,
      height: 230,
      borderRadius: 16,
      borderWidth: 3,
      borderColor: '#FFFFFF',
      backgroundColor: 'transparent',
    },
    overlayText: {
      color: '#FFFFFF',
      fontSize: 14,
      fontWeight: '700',
      backgroundColor: 'rgba(0,0,0,0.6)',
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 8,
    },
  });