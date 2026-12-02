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
import { ApiError } from '@/api/client';
import {
  AvailableStopItem,
  LiveVehiclePosition,
  StopRequestItem,
  createStopRequest,
  getAvailableStops,
} from '@/api/stopRequests';
import { useAuth } from '@/auth/AuthContext';
import { OsmMap } from '@/components/OsmMap';
import { QrScannerModal } from '@/components/QrScannerModal';
import { RiderNav } from '@/components/RiderNav';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

const STATUS_LABELS: Record<StopRequestItem['status'], string> = {
  sent: 'Enviada',
  upcoming: 'Próxima',
  closed: 'Cerrada',
};

const CLOSE_REASON_LABELS: Record<string, string> = {
  stop_passed:
    'El vehículo superó el paradero solicitado (esto no confirma que el bus se haya detenido).',
  trip_ended: 'El recorrido del vehículo finalizó antes de llegar al paradero.',
  passenger_unlinked: 'Te desvinculaste del vehículo.',
};

function formatTime(iso?: string | null) {
  if (!iso) return 'Sin registro';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Sin registro';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function TripScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [lookingUp, setLookingUp] = useState(false);
  const [confirmingBoarding, setConfirmingBoarding] = useState(false);
  const [unlinking, setUnlinking] = useState(false);
  const [requestingStop, setRequestingStop] = useState(false);

  const [boarding, setBoarding] = useState<ActiveBoarding | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [previewVehicle, setPreviewVehicle] = useState<BoardingVehicle | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [tripEndedMsg, setTripEndedMsg] = useState<string | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);

  // Datos en vivo del viaje vinculado (mapa + paraderos + seguimiento VIA-03)
  const [liveVehicle, setLiveVehicle] = useState<LiveVehiclePosition | null>(null);
  const [locationStale, setLocationStale] = useState(false);
  const [routeStops, setRouteStops] = useState<AvailableStopItem[]>([]);
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);
  const [activeRequest, setActiveRequest] = useState<StopRequestItem | null>(null);
  const [latestRequest, setLatestRequest] = useState<StopRequestItem | null>(null);

  const clearBoardingState = useCallback(() => {
    setBoarding(null);
    setPreviewVehicle(null);
    setLiveVehicle(null);
    setLocationStale(false);
    setRouteStops([]);
    setActiveRequest(null);
    setLatestRequest(null);
    setSelectedStopId(null);
  }, []);

  const loadStopsData = useCallback(
    async (silent = false) => {
      try {
        const res = await getAvailableStops();
        setLiveVehicle(res.vehicle);
        setLocationStale(res.locationStale);
        setRouteStops(res.stops);
        setActiveRequest(res.activeRequest);
        setLatestRequest(res.latestRequest);

        if (res.activeRequest) {
          setSelectedStopId(res.activeRequest.stopId);
        } else {
          setSelectedStopId((prev) => {
            const stillAvailable = res.stops.some((s) => s.stopId === prev && s.available);
            return stillAvailable ? prev : null;
          });
        }
      } catch (err) {
        if (
          err instanceof ApiError &&
          (err.code === 'TRIP_ENDED' || err.code === 'NO_ACTIVE_BOARDING')
        ) {
          clearBoardingState();
          setSuccessMsg(null);
          setErrorMsg(null);
          setTripEndedMsg(
            'Fin de recorrido: el vehículo llegó al paradero final y tu vinculación fue cerrada automáticamente.',
          );
          return;
        }
        // Si se pierde la conexión durante el refresco, conservamos el último estado conocido
        if (silent) {
          setLocationStale(true);
          return;
        }
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'No se pudieron cargar los paraderos del recorrido',
        );
      }
    },
    [clearBoardingState],
  );

  const loadCurrent = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const current = await getCurrentBoarding();
      setBoarding(current);
      if (current) {
        setTripEndedMsg(null);
        await loadStopsData(false);
      } else {
        clearBoardingState();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo consultar tu viaje actual');
    } finally {
      setLoading(false);
    }
  }, [clearBoardingState, loadStopsData]);

  useEffect(() => {
    loadCurrent();
  }, [loadCurrent, user?.id]);

  // Refresco automático silencioso cada 3 segundos mientras el pasajero está a bordo
  useEffect(() => {
    if (!boarding) return;
    const timer = setInterval(() => {
      loadStopsData(true);
    }, 3000);
    return () => clearInterval(timer);
  }, [boarding, loadStopsData]);

  const handleLookup = async (rawCode: string) => {
    const clean = rawCode.trim();
    if (!clean) {
      setErrorMsg('Ingresa el código del vehículo o escanea su QR.');
      return;
    }
    setLookingUp(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setTripEndedMsg(null);
    try {
      const vehicle = await lookupVehicleByCode(clean);
      setPreviewVehicle(vehicle);
      setCodeInput(vehicle.code);
    } catch (err) {
      setPreviewVehicle(null);
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo validar el código');
    } finally {
      setLookingUp(false);
    }
  };

  const handleConfirmBoarding = async () => {
    if (!previewVehicle) return;
    setConfirmingBoarding(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setTripEndedMsg(null);
    try {
      const created = await createBoarding(previewVehicle.code);
      setBoarding(created);
      setPreviewVehicle(null);
      setCodeInput('');
      await loadStopsData(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo completar la vinculación');
    } finally {
      setConfirmingBoarding(false);
    }
  };

  const handleRequestStop = async () => {
    if (!selectedStopId) {
      setErrorMsg('Selecciona un paradero disponible antes de solicitar la parada.');
      return;
    }
    setRequestingStop(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const created = await createStopRequest(selectedStopId);
      setActiveRequest(created);
      setLatestRequest(created);
      setSuccessMsg(
        `Solicitud enviada para el paradero ${created.stop?.code ?? ''} ${created.stop?.name ?? ''}.`,
      );
    } catch (err) {
      if (err instanceof ApiError && err.code === 'TRIP_ENDED') {
        clearBoardingState();
        setTripEndedMsg(
          'Fin de recorrido: el vehículo llegó al paradero final y tu vinculación fue cerrada automáticamente.',
        );
        return;
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo enviar la solicitud de parada',
      );
    } finally {
      setRequestingStop(false);
    }
  };

  const executeUnlink = async () => {
    setUnlinking(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    setTripEndedMsg(null);
    try {
      await unlinkCurrentBoarding();
      clearBoardingState();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo finalizar la vinculación');
    } finally {
      setUnlinking(false);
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

  const mapMarkers = useMemo(
    () =>
      routeStops.map((s) => ({
        id: s.stopId,
        label: String(s.sequence),
        latitude: s.latitude,
        longitude: s.longitude,
      })),
    [routeStops],
  );

  const mapPath = useMemo(
    () => routeStops.map((s) => ({ latitude: s.latitude, longitude: s.longitude })),
    [routeStops],
  );

  const mapVehicles = useMemo(() => {
    if (!liveVehicle) return [];
    return [
      {
        id: liveVehicle.id,
        code: liveVehicle.code,
        lineCode: liveVehicle.lineCode,
        color: liveVehicle.lineColor,
        latitude: liveVehicle.latitude,
        longitude: liveVehicle.longitude,
      },
    ];
  }, [liveVehicle]);

  const selectedStopObj = routeStops.find((s) => s.stopId === selectedStopId) ?? null;
  const lineColor = boarding?.vehicle.line?.color ?? colors.primary;
  const hasAvailableStops = routeStops.some((s) => s.available);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <RiderNav active="trip" />

      <Text style={styles.title}>Mi viaje</Text>
      <Text style={styles.subtitle}>
        {user
          ? `Sesión activa: ${user.name}`
          : 'Modo invitado: puedes vincularte a un vehículo sin iniciar sesión.'}
      </Text>

      {tripEndedMsg && (
        <View style={styles.tripEndedBox}>
          <Text style={styles.tripEndedTitle}>Fin de recorrido</Text>
          <Text style={styles.tripEndedText}>{tripEndedMsg}</Text>
        </View>
      )}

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
          {/* Encabezado compacto del vehículo vinculado */}
          <View style={styles.card}>
            <View style={styles.vehicleRow}>
              <View style={[styles.lineBadge, { backgroundColor: lineColor }]}>
                <Text style={styles.lineBadgeText}>
                  {boarding.vehicle.line?.code ?? 'BUS'}
                </Text>
              </View>
              <View style={styles.flex1}>
                <Text style={styles.cardTitle}>
                  {boarding.vehicle.code} · {boarding.vehicle.plate}
                </Text>
                <Text style={styles.cardSub}>
                  {boarding.vehicle.route
                    ? boarding.vehicle.route.direction
                    : boarding.vehicle.line?.name}
                </Text>
              </View>
              <Pressable
                style={[styles.dangerBtnCompact, unlinking && styles.disabledBtn]}
                disabled={unlinking}
                onPress={handleUnlinkPress}
              >
                <Text style={styles.dangerBtnText}>
                  {unlinking ? 'Saliendo...' : 'Desvincularme'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Aviso de información atrasada (VIA-03) */}
          {locationStale && (
            <View style={styles.staleBox}>
              <Text style={styles.staleTitle}>Información atrasada</Text>
              <Text style={styles.staleText}>
                No se han recibido actualizaciones recientes de la ubicación del vehículo. Se
                conserva el último estado conocido (último reporte:{' '}
                {formatTime(liveVehicle?.lastReportedAt)}).
              </Text>
            </View>
          )}

          {/* Mapa en vivo del recorrido y ubicación del bus */}
          {routeStops.length > 0 && (
            <View style={styles.mapCard}>
              <OsmMap
                height={340}
                markers={mapMarkers}
                vehicles={mapVehicles}
                path={mapPath}
                pathColor={lineColor}
                markerColor={lineColor}
                selectedColor={colors.accent}
                textColor={colors.text}
                selectedId={selectedStopId}
                onSelect={(stopId) => {
                  if (activeRequest) return;
                  const target = routeStops.find((s) => s.stopId === stopId);
                  if (target && target.available) {
                    setErrorMsg(null);
                    setSelectedStopId(stopId);
                  }
                }}
              />
            </View>
          )}

          {/* Seguimiento y solicitud de parada (VIA-02 y VIA-03) */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Seguimiento de parada</Text>

            {activeRequest ? (
              <View
                style={[
                  styles.requestSummaryBox,
                  activeRequest.status === 'upcoming' && styles.requestUpcomingBox,
                ]}
              >
                <View
                  style={[
                    styles.statusPill,
                    activeRequest.status === 'upcoming' && styles.statusPillUpcoming,
                  ]}
                >
                  <Text style={styles.statusPillText}>
                    Estado: {STATUS_LABELS[activeRequest.status]}
                  </Text>
                </View>

                <Text style={styles.requestStopTitle}>
                  {activeRequest.stopSequence}. {activeRequest.stop?.code} ·{' '}
                  {activeRequest.stop?.name}
                </Text>

                <Text style={styles.muted}>
                  {activeRequest.status === 'upcoming'
                    ? 'Tu paradero de destino es el siguiente del recorrido. Prepárate para bajar.'
                    : 'El aviso quedó registrado para el conductor. El estado se actualizará automáticamente durante el recorrido.'}
                </Text>
              </View>
            ) : (
              <>
                {latestRequest && latestRequest.status === 'closed' && (
                  <View style={styles.requestClosedBox}>
                    <View style={styles.statusPillClosed}>
                      <Text style={styles.statusPillClosedText}>
                        Estado: {STATUS_LABELS.closed}
                      </Text>
                    </View>
                    <Text style={styles.requestStopTitle}>
                      {latestRequest.stopSequence}. {latestRequest.stop?.code} ·{' '}
                      {latestRequest.stop?.name}
                    </Text>
                    <Text style={styles.muted}>
                      Motivo:{' '}
                      {CLOSE_REASON_LABELS[latestRequest.closeReason ?? ''] ??
                        'La solicitud fue cerrada.'}
                    </Text>
                  </View>
                )}

                {hasAvailableStops ? (
                  <>
                    <Text style={styles.muted}>
                      Toca un paradero disponible en el mapa o en la lista para elegir dónde
                      bajar. El recorrido se actualiza automáticamente.
                    </Text>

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

                    {selectedStopObj && (
                      <View style={styles.selectedPreview}>
                        <Text style={styles.infoLabel}>Destino elegido</Text>
                        <Text style={styles.infoValue}>
                          {selectedStopObj.sequence}. {selectedStopObj.code} ·{' '}
                          {selectedStopObj.name}
                        </Text>
                      </View>
                    )}

                    <Pressable
                      style={[
                        styles.primaryBtn,
                        (!selectedStopId || requestingStop) && styles.disabledBtn,
                      ]}
                      disabled={!selectedStopId || requestingStop}
                      onPress={handleRequestStop}
                    >
                      <Text style={styles.primaryBtnText}>
                        {requestingStop ? 'Enviando aviso...' : 'Solicitar parada'}
                      </Text>
                    </Pressable>
                  </>
                ) : (
                  <Text style={styles.muted}>
                    No quedan paraderos posteriores disponibles en este recorrido.
                  </Text>
                )}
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
              disabled={confirmingBoarding}
              onPress={() => {
                setPreviewVehicle(null);
                setErrorMsg(null);
              }}
            >
              <Text style={styles.cancelBtnText}>Cancelar</Text>
            </Pressable>
            <Pressable
              style={[
                styles.primaryBtn,
                styles.flex1,
                confirmingBoarding && styles.disabledBtn,
              ]}
              disabled={confirmingBoarding}
              onPress={handleConfirmBoarding}
            >
              <Text style={styles.primaryBtnText}>
                {confirmingBoarding ? 'Vinculando...' : 'Confirmar vinculación'}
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
              setTripEndedMsg(null);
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
            style={[styles.primaryBtn, lookingUp && styles.disabledBtn]}
            disabled={lookingUp}
            onPress={() => handleLookup(codeInput)}
          >
            <Text style={styles.primaryBtnText}>
              {lookingUp ? 'Buscando vehículo...' : 'Buscar vehículo'}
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
    sectionGap: { gap: 14 },
    tripEndedBox: {
      backgroundColor: colors.accent,
      padding: 14,
      borderRadius: 12,
      marginBottom: 14,
      gap: 4,
    },
    tripEndedTitle: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
    tripEndedText: { color: colors.onPrimary, fontSize: 13 },
    staleBox: {
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.accent,
      padding: 12,
      borderRadius: 12,
      gap: 4,
    },
    staleTitle: { color: colors.accent, fontWeight: '700', fontSize: 14 },
    staleText: { color: colors.text, fontSize: 12 },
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
      padding: 16,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 12,
    },
    mapCard: {
      backgroundColor: colors.white,
      borderRadius: 14,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.secondary,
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
    dangerBtnCompact: {
      borderWidth: 1,
      borderColor: colors.error,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 8,
      alignItems: 'center',
    },
    dangerBtnText: { color: colors.error, fontWeight: '700', fontSize: 13 },
    cancelBtn: {
      backgroundColor: colors.secondary,
      paddingHorizontal: 16,
      paddingVertical: 14,
      borderRadius: 10,
      alignItems: 'center',
    },
    cancelBtnText: { color: colors.text, fontWeight: '700', fontSize: 14 },
    disabledBtn: { opacity: 0.5 },
    vehicleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    lineBadge: {
      minWidth: 44,
      paddingHorizontal: 10,
      paddingVertical: 8,
      borderRadius: 10,
      alignItems: 'center',
    },
    lineBadgeText: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
    flex1: { flex: 1 },
    cardTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
    cardSub: { fontSize: 12, color: colors.primary },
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
    requestUpcomingBox: {
      borderColor: colors.accent,
      borderWidth: 2,
    },
    requestClosedBox: {
      backgroundColor: colors.background,
      padding: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 6,
    },
    statusPill: {
      alignSelf: 'flex-start',
      backgroundColor: colors.primary,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
    },
    statusPillUpcoming: {
      backgroundColor: colors.accent,
    },
    statusPillText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
    statusPillClosed: {
      alignSelf: 'flex-start',
      backgroundColor: colors.secondary,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
    },
    statusPillClosedText: { color: colors.text, fontSize: 12, fontWeight: '700' },
    requestStopTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  });