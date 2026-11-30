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
import {
  AvailableStopItem,
  StopRequestItem,
  createStopRequest,
  getAvailableStops,
} from '@/api/stopRequests';
import { useAuth } from '@/auth/AuthContext';
import { QrScannerModal } from '@/components/QrScannerModal';
import { RiderNav } from '@/components/RiderNav';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

const STATUS_LABELS: Record<StopRequestItem['status'], string> = {
  sent: 'Enviada',
  upcoming: 'Próxima',
  closed: 'Cerrada',
};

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
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  // Estados de VIA-02 (paraderos disponibles y solicitud de parada)
  const [stopsLoading, setStopsLoading] = useState(false);
  const [routeStops, setRouteStops] = useState<AvailableStopItem[]>([]);
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);
  const [activeRequest, setActiveRequest] = useState<StopRequestItem | null>(null);

  const loadStopsData = useCallback(async () => {
    setStopsLoading(true);
    try {
      const res = await getAvailableStops();
      setRouteStops(res.stops);
      setActiveRequest(res.activeRequest);
      if (res.activeRequest) {
        setSelectedStopId(res.activeRequest.stopId);
      } else {
        setSelectedStopId((prev) => {
          const stillAvailable = res.stops.some((s) => s.stopId === prev && s.available);
          return stillAvailable ? prev : null;
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron cargar los paraderos del recorrido',
      );
    } finally {
      setStopsLoading(false);
    }
  }, []);

  const loadCurrent = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const current = await getCurrentBoarding();
      setBoarding(current);
      if (current) {
        await loadStopsData();
      } else {
        setRouteStops([]);
        setActiveRequest(null);
        setSelectedStopId(null);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo consultar tu viaje actual');
    } finally {
      setLoading(false);
    }
  }, [loadStopsData]);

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
    setSuccessMsg(null);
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
    setSuccessMsg(null);
    try {
      const created = await createBoarding(previewVehicle.code);
      setBoarding(created);
      setPreviewVehicle(null);
      setCodeInput('');
      await loadStopsData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo completar la vinculación');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestStop = async () => {
    if (!selectedStopId) {
      setErrorMsg('Selecciona un paradero disponible antes de solicitar la parada.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const created = await createStopRequest(selectedStopId);
      setActiveRequest(created);
      setSuccessMsg(
        `Solicitud enviada para el paradero ${created.stop?.code ?? ''} ${created.stop?.name ?? ''}.`,
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo enviar la solicitud de parada');
    } finally {
      setSubmitting(false);
    }
  };

  const executeUnlink = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await unlinkCurrentBoarding();
      setBoarding(null);
      setPreviewVehicle(null);
      setRouteStops([]);
      setActiveRequest(null);
      setSelectedStopId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo finalizar la vinculación');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUnlinkPress = () => {
    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm('¿Deseas desvincularte de este vehículo?')
      ) {
        executeUnlink();
      }
      return;
    }
    Alert.alert('Finalizar vinculación', '¿Deseas desvincularte de este vehículo?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Desvincularme', style: 'destructive', onPress: executeUnlink },
    ]);
  };

  const selectedStopObj = routeStops.find((s) => s.stopId === selectedStopId) ?? null;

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

      {successMsg && (
        <View style={styles.successBox}>
          <Text style={styles.successText}>{successMsg}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>Consultando viaje actual...</Text>
        </View>
      ) : boarding ? (
        <View style={styles.sectionGap}>
          {/* Tarjeta del vehículo vinculado (VIA-01) */}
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

            <View style={styles.actionsRow}>
              {boarding.vehicle.line && (
                <Pressable
                  style={[styles.secondaryBtn, styles.flex1]}
                  onPress={() => router.push(`./lines/${boarding.vehicle.line!.id}`)}
                >
                  <Text style={styles.secondaryBtnText}>Ver en mapa</Text>
                </Pressable>
              )}
              <Pressable
                style={[styles.dangerBtn, styles.flex1, submitting && styles.disabledBtn]}
                disabled={submitting}
                onPress={handleUnlinkPress}
              >
                <Text style={styles.dangerBtnText}>
                  {submitting ? 'Saliendo...' : 'Desvincularme'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Sección de selección de destino y solicitud de parada (VIA-02) */}
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.sectionTitle}>Solicitud de parada</Text>
              <Pressable onPress={loadStopsData} disabled={stopsLoading}>
                <Text style={styles.refreshLink}>
                  {stopsLoading ? 'Actualizando...' : 'Actualizar'}
                </Text>
              </Pressable>
            </View>

            {activeRequest ? (
              <View style={styles.requestSummaryBox}>
                <View style={styles.statusPill}>
                  <Text style={styles.statusPillText}>
                    Estado: {STATUS_LABELS[activeRequest.status]}
                  </Text>
                </View>
                <Text style={styles.requestStopTitle}>
                  {activeRequest.stopSequence}. {activeRequest.stop?.code} ·{' '}
                  {activeRequest.stop?.name}
                </Text>
                <Text style={styles.muted}>
                  Tu aviso ya fue registrado para el conductor. Solo puedes mantener una solicitud
                  pendiente por viaje.
                </Text>
              </View>
            ) : (
              <>
                <Text style={styles.muted}>
                  Elige el paradero donde deseas bajar. Solo están habilitados los paraderos que el
                  vehículo aún no ha superado.
                </Text>

                {stopsLoading && routeStops.length === 0 ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <View style={styles.stopsList}>
                    {routeStops.map((stop) => {
                      const isSelected = selectedStopId === stop.stopId;
                      return (
                        <Pressable
                          key={stop.stopId}
                          disabled={!stop.available}
                          style={[
                            styles.stopItem,
                            stop.passed && styles.stopItemPassed,
                            isSelected && styles.stopItemSelected,
                          ]}
                          onPress={() => {
                            setErrorMsg(null);
                            setSelectedStopId(stop.stopId);
                          }}
                        >
                          <View
                            style={[
                              styles.seqBadge,
                              stop.passed && styles.seqBadgePassed,
                              isSelected && styles.seqBadgeSelected,
                            ]}
                          >
                            <Text style={styles.seqText}>{stop.sequence}</Text>
                          </View>
                          <View style={styles.flex1}>
                            <Text
                              style={[
                                styles.stopName,
                                stop.passed && styles.stopNamePassed,
                              ]}
                            >
                              {stop.code} · {stop.name}
                            </Text>
                            <Text style={styles.stopMeta}>
                              {stop.passed
                                ? 'Paradero superado'
                                : isSelected
                                  ? 'Seleccionado como destino'
                                  : 'Disponible'}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                )}

                {selectedStopObj && (
                  <View style={styles.selectedPreview}>
                    <Text style={styles.infoLabel}>Destino elegido</Text>
                    <Text style={styles.infoValue}>
                      {selectedStopObj.sequence}. {selectedStopObj.code} · {selectedStopObj.name}
                    </Text>
                  </View>
                )}

                <Pressable
                  style={[
                    styles.primaryBtn,
                    (!selectedStopId || submitting) && styles.disabledBtn,
                  ]}
                  disabled={!selectedStopId || submitting}
                  onPress={handleRequestStop}
                >
                  <Text style={styles.primaryBtnText}>
                    {submitting ? 'Enviando aviso...' : 'Solicitar parada'}
                  </Text>
                </Pressable>
              </>
            )}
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
    sectionGap: { gap: 16 },
    errorBox: {
      backgroundColor: colors.error,
      padding: 12,
      borderRadius: 10,
      marginBottom: 14,
    },
    errorText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
    successBox: {
      backgroundColor: colors.primary,
      padding: 12,
      borderRadius: 10,
      marginBottom: 14,
    },
    successText: { color: colors.onPrimary, fontWeight: '600', fontSize: 13 },
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 12,
    },
    cardHeaderRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    refreshLink: { fontSize: 13, fontWeight: '700', color: colors.primary },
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
    disabledBtn: { opacity: 0.5 },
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
    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
    stopsList: { gap: 8 },
    stopItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      padding: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.secondary,
      backgroundColor: colors.background,
    },
    stopItemPassed: {
      opacity: 0.45,
    },
    stopItemSelected: {
      borderColor: colors.primary,
      borderWidth: 2,
    },
    seqBadge: {
      width: 28,
      height: 28,
      borderRadius: 14,
      backgroundColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    seqBadgePassed: {
      backgroundColor: colors.secondary,
    },
    seqBadgeSelected: {
      backgroundColor: colors.accent,
    },
    seqText: { color: colors.onPrimary, fontWeight: '700', fontSize: 12 },
    stopName: { fontSize: 14, fontWeight: '700', color: colors.text },
    stopNamePassed: { textDecorationLine: 'line-through' },
    stopMeta: { fontSize: 12, color: colors.primary },
    selectedPreview: {
      backgroundColor: colors.background,
      padding: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      gap: 2,
    },
    requestSummaryBox: {
      backgroundColor: colors.background,
      padding: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      gap: 8,
    },
    statusPill: {
      alignSelf: 'flex-start',
      backgroundColor: colors.primary,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
    },
    statusPillText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
    requestStopTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  });