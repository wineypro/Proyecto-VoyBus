import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  ActiveBoarding,
  BoardingVehicle,
  createBoarding,
  getCurrentBoarding,
  lookupVehicleByCode,
  unlinkCurrentBoarding,
} from '@/api/boardings';
import { useAuth } from '@/auth/AuthContext';
import { QrScannerModal } from '@/components/QrScannerModal';
import { RiderNav } from '@/components/RiderNav';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

export default function TripScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [boarding, setBoarding] = useState<ActiveBoarding | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [previewVehicle, setPreviewVehicle] = useState<BoardingVehicle | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  const loadCurrent = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const current = await getCurrentBoarding();
      setBoarding(current);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo consultar tu viaje actual');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCurrent();
  }, [loadCurrent, user?.id]);

  const handleLookup = async (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) {
      setErrorMsg('Ingresa el código del vehículo o escanea su QR.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const vehicle = await lookupVehicleByCode(clean);
      setPreviewVehicle(vehicle);
      setCodeInput(vehicle.code);
    } catch (err) {
      setPreviewVehicle(null);
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo validar el código');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmBoarding = async () => {
    if (!previewVehicle) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await createBoarding(previewVehicle.code);
      setBoarding(created);
      setPreviewVehicle(null);
      setCodeInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo completar la vinculación');
    } finally {
      setSubmitting(false);
    }
  };

  const executeUnlink = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await unlinkCurrentBoarding();
      setBoarding(null);
      setPreviewVehicle(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo finalizar la vinculación');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlinkPress = () => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('¿Deseas desvincularte de este vehículo?')) {
        executeUnlink();
      }
      return;
    }
    Alert.alert(
      'Finalizar vinculación',
      '¿Deseas desvincularte de este vehículo?',
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Desvincularme', style: 'destructive', onPress: executeUnlink },
      ],
    );
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <RiderNav active="trip" />

      <Text style={styles.title}>Mi viaje</Text>
      <Text style={styles.subtitle}>
        {user
          ? `Sesión activa: ${user.name}`
          : 'Modo invitado: puedes vincularte a un vehículo sin iniciar sesión.'}
      </Text>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>Consultando viaje actual...</Text>
        </View>
      ) : boarding ? (
        /* ESTADO 3: Pasajero vinculado a un vehículo */
        <View style={styles.card}>
          <View style={styles.activeBadge}>
            <Text style={styles.activeBadgeText}>Vinculado a bordo</Text>
          </View>

          <View style={styles.vehicleRow}>
            <View
              style={[
                styles.lineBadge,
                { backgroundColor: boarding.vehicle.line?.color ?? colors.primary },
              ]}
            >
              <Text style={styles.lineBadgeText}>
                {boarding.vehicle.line?.code ?? 'BUS'}
              </Text>
            </View>
            <View style={styles.flex1}>
              <Text style={styles.cardTitle}>
                {boarding.vehicle.code} · {boarding.vehicle.plate}
              </Text>
              <Text style={styles.cardSub}>
                {boarding.vehicle.line?.name ?? 'Línea activa'}
              </Text>
            </View>
          </View>

          {boarding.vehicle.route && (
            <View style={styles.infoBlock}>
              <Text style={styles.infoLabel}>Sentido del recorrido</Text>
              <Text style={styles.infoValue}>{boarding.vehicle.route.direction}</Text>
              <Text style={styles.infoMuted}>
                {boarding.vehicle.route.origin} → {boarding.vehicle.route.destination}
              </Text>
            </View>
          )}

          <Text style={styles.hintText}>
            Solo puedes estar vinculado a un vehículo a la vez. Para cambiar de bus, primero
            desvincúlate de este viaje.
          </Text>

          <View style={styles.actionsCol}>
            {boarding.vehicle.line && (
              <Pressable
                style={styles.secondaryBtn}
                onPress={() => router.push(`./lines/${boarding.vehicle.line!.id}`)}
              >
                <Text style={styles.secondaryBtnText}>Ver recorrido en el mapa</Text>
              </Pressable>
            )}

            <Pressable
              style={[styles.dangerBtn, submitting && styles.disabledBtn]}
              disabled={submitting}
              onPress={handleUnlinkPress}
            >
              <Text style={styles.dangerBtnText}>
                {submitting ? 'Desvinculando...' : 'Desvincularme del vehículo'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : previewVehicle ? (
        /* ESTADO 2: Confirmación antes de vincular */
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Confirma tu vehículo</Text>

          <View style={styles.vehicleRow}>
            <View
              style={[
                styles.lineBadge,
                { backgroundColor: previewVehicle.line?.color ?? colors.primary },
              ]}
            >
              <Text style={styles.lineBadgeText}>{previewVehicle.line?.code ?? 'BUS'}</Text>
            </View>
            <View style={styles.flex1}>
              <Text style={styles.cardTitle}>
                {previewVehicle.code} · {previewVehicle.plate}
              </Text>
              <Text style={styles.cardSub}>{previewVehicle.line?.name}</Text>
            </View>
          </View>

          {previewVehicle.route && (
            <View style={styles.infoBlock}>
              <Text style={styles.infoLabel}>Sentido</Text>
              <Text style={styles.infoValue}>{previewVehicle.route.direction}</Text>
              <Text style={styles.infoMuted}>
                {previewVehicle.route.origin} → {previewVehicle.route.destination}
              </Text>
            </View>
          )}

          <View style={styles.actionsRow}>
            <Pressable
              style={styles.cancelBtn}
              disabled={submitting}
              onPress={() => {
                setPreviewVehicle(null);
                setErrorMsg(null);
              }}
            >
              <Text style={styles.cancelBtnText}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={[styles.primaryBtn, styles.flex1, submitting && styles.disabledBtn]}
              disabled={submitting}
              onPress={handleConfirmBoarding}
            >
              <Text style={styles.primaryBtnText}>
                {submitting ? 'Vinculando...' : 'Confirmar vinculación'}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : (
        /* ESTADO 1: Sin viaje activo (QR o código manual) */
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Vincularse a un vehículo</Text>
          <Text style={styles.muted}>
            Escanea el código QR ubicado dentro del bus o ingresa su código manualmente.
          </Text>

          <Pressable
            style={styles.qrBtn}
            onPress={() => {
              setErrorMsg(null);
              setScannerOpen(true);
            }}
          >
            <Text style={styles.qrBtnText}>Escanear código QR</Text>
          </Pressable>

          <Text style={styles.dividerText}>o ingresa el código manual</Text>

          <TextInput
            style={styles.input}
            placeholder="Ej. BUS-01"
            placeholderTextColor={colors.primary}
            value={codeInput}
            onChangeText={setCodeInput}
            autoCapitalize="characters"
            autoCorrect={false}
          />

          <Pressable
            style={[styles.primaryBtn, submitting && styles.disabledBtn]}
            disabled={submitting}
            onPress={() => handleLookup(codeInput)}
          >
            <Text style={styles.primaryBtnText}>
              {submitting ? 'Buscando vehículo...' : 'Buscar vehículo'}
            </Text>
          </Pressable>
        </View>
      )}

      <QrScannerModal
        visible={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScanned={(scannedCode) => {
          setScannerOpen(false);
          handleLookup(scannedCode);
        }}
      />
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingTop: 50, paddingBottom: 40 },
    title: { fontSize: 24, fontWeight: '700', color: colors.primary, marginBottom: 4 },
    subtitle: { fontSize: 13, color: colors.text, opacity: 0.8, marginBottom: 16 },
    centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 10 },
    errorBox: {
      backgroundColor: colors.error,
      padding: 12,
      borderRadius: 10,
      marginBottom: 14,
    },
    errorText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 12,
    },
    sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
    muted: { fontSize: 13, color: colors.text, opacity: 0.75 },
    qrBtn: {
      backgroundColor: colors.accent,
      paddingVertical: 14,
      borderRadius: 10,
      alignItems: 'center',
    },
    qrBtnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
    dividerText: {
      textAlign: 'center',
      fontSize: 12,
      color: colors.primary,
      fontWeight: '600',
    },
    input: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.secondary,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      color: colors.text,
    },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 14,
      borderRadius: 10,
      alignItems: 'center',
    },
    primaryBtnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
    secondaryBtn: {
      borderWidth: 1,
      borderColor: colors.primary,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: 'center',
    },
    secondaryBtnText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
    dangerBtn: {
      borderWidth: 1,
      borderColor: colors.error,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: 'center',
    },
    dangerBtnText: { color: colors.error, fontWeight: '700', fontSize: 14 },
    cancelBtn: {
      backgroundColor: colors.secondary,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderRadius: 10,
      alignItems: 'center',
    },
    cancelBtnText: { color: colors.text, fontWeight: '700', fontSize: 14 },
    disabledBtn: { opacity: 0.6 },
    activeBadge: {
      alignSelf: 'flex-start',
      backgroundColor: colors.primary,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
    },
    activeBadgeText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
    vehicleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    lineBadge: {
      minWidth: 48,
      paddingHorizontal: 10,
      paddingVertical: 10,
      borderRadius: 10,
      alignItems: 'center',
    },
    lineBadgeText: { color: colors.onPrimary, fontWeight: '700', fontSize: 16 },
    flex1: { flex: 1 },
    cardTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
    cardSub: { fontSize: 13, color: colors.primary },
    infoBlock: {
      backgroundColor: colors.background,
      padding: 12,
      borderRadius: 10,
      gap: 2,
    },
    infoLabel: { fontSize: 12, fontWeight: '700', color: colors.primary },
    infoValue: { fontSize: 15, fontWeight: '700', color: colors.text },
    infoMuted: { fontSize: 12, color: colors.text, opacity: 0.75 },
    hintText: { fontSize: 12, color: colors.text, opacity: 0.7 },
    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
    actionsCol: { gap: 10, marginTop: 4 },
  });