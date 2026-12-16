import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  DriverAssignmentResponse,
  DriverStopAlert,
  DriverTrip,
  DriverVehicle,
  finishDriverTrip,
  getCurrentDriverTrip,
  getDriverAlerts,
  getDriverAssignment,
  startDriverTrip,
  updateDriverLocation,
} from '@/api/driver';
import { useAuth } from '@/auth/AuthContext';
import { DriverNav } from '@/components/DriverNav';
import { OsmMap } from '@/components/OsmMap';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';
import { playStopAlertSound } from '@/utils/alertSound';

const GPS_INTERVAL_MS = 5000;

// Modo demostración: con EXPO_PUBLIC_DEMO_GPS=true el viaje se recorre solo, paradero a paradero,
// en vez de usar el GPS real del teléfono (útil para probar sin salir a la calle).
const DEMO_GPS = process.env.EXPO_PUBLIC_DEMO_GPS === 'true';
const DEMO_STEP = 0.15; // fracción de tramo entre paraderos que avanza en cada envío (cada 5 s)
const ALERTS_INTERVAL_MS = 4000;
const STALE_MS = 20000;

function formatTime(iso?: string | null) {
  if (!iso) return '--:--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

function formatShortTime(iso?: string | null) {
  if (!iso) return '--:--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

const TRIP_STATUS_LABELS: Record<DriverTrip['status'], string> = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  completed: 'Finalizado',
};

export default function DriverHomeScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [assignment, setAssignment] = useState<DriverAssignmentResponse | null>(null);
  const [activeTrip, setActiveTrip] = useState<DriverTrip | null>(null);
  const [liveVehicle, setLiveVehicle] = useState<DriverVehicle | null>(null);
  const [locationStale, setLocationStale] = useState(false);
  const [lastCoords, setLastCoords] = useState<{ latitude: number; longitude: number } | null>(
    null,
  );
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);
  const [alerts, setAlerts] = useState<DriverStopAlert[]>([]);
  const [totalRequests, setTotalRequests] = useState(0);
  const [alertsOffline, setAlertsOffline] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const sendingRef = useRef(false);
  const seenRequestIdsRef = useRef<Set<number>>(new Set());

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [assignData, currentData] = await Promise.all([
        getDriverAssignment(),
        getCurrentDriverTrip(),
      ]);
      setAssignment(assignData);

      if (currentData) {
        setActiveTrip(currentData.trip);
        setLiveVehicle(currentData.vehicle);
        if (currentData.vehicle) {
          setLastCoords({
            latitude: currentData.vehicle.latitude,
            longitude: currentData.vehicle.longitude,
          });
          setLastUpdatedAt(currentData.vehicle.lastReportedAt);
          setLocationStale(currentData.vehicle.locationStale);
        }
      } else {
        setActiveTrip(null);
        setLiveVehicle(assignData.vehicle);
        setLocationStale(false);
        setAlerts([]);
        setTotalRequests(0);
        if (assignData.vehicle) {
          setLastCoords({
            latitude: assignData.vehicle.latitude,
            longitude: assignData.vehicle.longitude,
          });
          setLastUpdatedAt(assignData.vehicle.lastReportedAt);
        }
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo cargar tu asignación de conductor.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    seenRequestIdsRef.current.clear();
    demoProgressRef.current = 0;
    demoStopsRef.current = [...(activeTrip?.stops ?? [])]
      .sort((a, b) => a.sequence - b.sequence)
      .map((st) => ({ latitude: st.latitude, longitude: st.longitude }));
  }, [activeTrip?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const demoStopsRef = useRef<{ latitude: number; longitude: number }[]>([]);
  const demoProgressRef = useRef(0);

  // Siguiente punto del recorrido simulado (se queda en el último paradero al terminar).
  const nextDemoPoint = () => {
    const stops = demoStopsRef.current;
    if (stops.length === 0) return null;
    const last = stops.length - 1;
    demoProgressRef.current = Math.min(demoProgressRef.current + DEMO_STEP, last);
    const p = demoProgressRef.current;
    const i = Math.min(Math.floor(p), last);
    const a = stops[i];
    const b = stops[Math.min(i + 1, last)];
    const f = p - i;
    return {
      latitude: a.latitude + (b.latitude - a.latitude) * f,
      longitude: a.longitude + (b.longitude - a.longitude) * f,
    };
  };

  const sendCurrentGps = useCallback(async () => {
    if (sendingRef.current) return;
    sendingRef.current = true;
    try {
      const demo = DEMO_GPS ? nextDemoPoint() : null;
      const pos = demo
        ? { coords: demo }
        : await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = pos.coords;
      const updated = await updateDriverLocation(latitude, longitude);
      setLastCoords({ latitude: updated.latitude, longitude: updated.longitude });
      setLastUpdatedAt(updated.lastReportedAt);
      setLocationStale(false);
      setLiveVehicle((prev) =>
        prev
          ? {
              ...prev,
              latitude: updated.latitude,
              longitude: updated.longitude,
              lastReportedAt: updated.lastReportedAt,
              locationStale: false,
            }
          : prev,
      );
    } catch {
      setLocationStale(true);
    } finally {
      sendingRef.current = false;
    }
  }, []);

  const pollAlerts = useCallback(async () => {
    try {
      const res = await getDriverAlerts();
      setAlerts(res.alerts);
      setTotalRequests(res.totalRequests);
      setAlertsOffline(false);

      let hasNewRequest = false;
      for (const alert of res.alerts) {
        for (const reqId of alert.requestIds) {
          if (!seenRequestIdsRef.current.has(reqId)) {
            seenRequestIdsRef.current.add(reqId);
            hasNewRequest = true;
          }
        }
      }

      if (hasNewRequest) {
        playStopAlertSound();
      }
    } catch {
      setAlertsOffline(true);
    }
  }, []);

  useEffect(() => {
    if (!activeTrip) return;

    sendCurrentGps();
    pollAlerts();

    const gpsTimer = setInterval(sendCurrentGps, GPS_INTERVAL_MS);
    const alertsTimer = setInterval(pollAlerts, ALERTS_INTERVAL_MS);
    const staleTimer = setInterval(() => {
      if (!lastUpdatedAt) return;
      const elapsed = Date.now() - new Date(lastUpdatedAt).getTime();
      if (elapsed > STALE_MS) {
        setLocationStale(true);
      }
    }, 5000);

    return () => {
      clearInterval(gpsTimer);
      clearInterval(alertsTimer);
      clearInterval(staleTimer);
    };
  }, [activeTrip, sendCurrentGps, pollAlerts, lastUpdatedAt]);

  const handleStartTrip = async (shiftTripId?: number) => {
    setErrorMsg(null);
    setInfoMsg(null);

    if (assignment?.shift?.status !== 'in_progress') {
      setErrorMsg('Debes iniciar tu turno en la pestaña Turnos antes de comenzar un viaje.');
      return;
    }

    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      setErrorMsg(
        'Debes habilitar el permiso de ubicación en tu dispositivo para iniciar el viaje y compartir el GPS.',
      );
      return;
    }

    setSubmitting(true);
    try {
      const started = await startDriverTrip(shiftTripId);
      if (started) {
        setActiveTrip(started.trip);
        setLiveVehicle(started.vehicle);
        setInfoMsg('Viaje iniciado. Compartiendo ubicación GPS y escuchando alertas de parada.');
        await loadData();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo iniciar el viaje.');
    } finally {
      setSubmitting(false);
    }
  };

  const executeFinishTrip = async () => {
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const res = await finishDriverTrip();
      setActiveTrip(null);
      setLocationStale(false);
      setAlerts([]);
      setTotalRequests(0);
      setInfoMsg(
        `Viaje finalizado a las ${formatTime(res.actualEndAt)}. Pasajeros desvinculados: ${res.unlinkedPassengers}.`,
      );
      await loadData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo finalizar el viaje.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishPress = () => {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.confirm('¿Deseas finalizar el viaje actual?')) {
        executeFinishTrip();
      }
      return;
    }
    Alert.alert('Finalizar viaje', '¿Deseas finalizar el viaje actual y detener el envío de GPS?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Finalizar', style: 'destructive', onPress: executeFinishTrip },
    ]);
  };

  const mapMarkers = useMemo(
    () =>
      (activeTrip?.stops ?? []).map((s) => ({
        id: s.stopId,
        label: String(s.sequence),
        latitude: s.latitude,
        longitude: s.longitude,
      })),
    [activeTrip],
  );

  const mapPath = useMemo(
    () =>
      (activeTrip?.stops ?? []).map((s) => ({
        latitude: s.latitude,
        longitude: s.longitude,
      })),
    [activeTrip],
  );

  const mapVehicles = useMemo(() => {
    if (!liveVehicle || !lastCoords) return [];
    return [
      {
        id: liveVehicle.id,
        code: liveVehicle.code,
        lineCode: liveVehicle.line?.code ?? 'BUS',
        color: liveVehicle.line?.color ?? colors.primary,
        latitude: lastCoords.latitude,
        longitude: lastCoords.longitude,
      },
    ];
  }, [liveVehicle, lastCoords, colors.primary]);

  const lineColor =
    activeTrip?.route?.line?.color ?? assignment?.vehicle?.line?.color ?? colors.primary;
  const nextPendingTrip = assignment?.trips.find((t) => t.status === 'pending') ?? null;
  const isShiftActive = assignment?.shift?.status === 'in_progress';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <DriverNav active="home" />

      <Text style={styles.title}>Gestión de viaje</Text>
      <Text style={styles.subtitle}>
        Conductor: {user?.name ?? 'Conductor'} ({user?.email})
      </Text>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {infoMsg && (
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>{infoMsg}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>Cargando asignación...</Text>
        </View>
      ) : !assignment?.shift || !assignment.vehicle ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Sin turno asignado</Text>
          <Text style={styles.muted}>
            No tienes un turno ni vehículo asignado en este momento.
          </Text>
        </View>
      ) : (
        <View style={styles.sectionGap}>
          {/* Banner automático de alertas de parada (VEH-02, no bloqueante) */}
          {activeTrip && alerts.length > 0 && (
            <View style={styles.alertBanner}>
              <View style={styles.rowBetween}>
                <Text style={styles.alertBannerTitle}>
                  Solicitudes de parada pendientes ({totalRequests})
                </Text>
                <Text style={styles.alertBannerBadge}>Próxima: #{alerts[0].stopSequence}</Text>
              </View>
              {alerts.map((item) => (
                <View key={item.stopId} style={styles.alertRow}>
                  <View style={styles.flex1}>
                    <Text style={styles.alertStopName}>
                      {item.stopSequence}. {item.stopName}
                    </Text>
                    <Text style={styles.alertStopMeta}>
                      Código {item.stopCode} · Última: {formatTime(item.latestRequestedAt)}
                    </Text>
                  </View>
                  <View style={styles.alertCountPill}>
                    <Text style={styles.alertCountText}>
                      {item.requestCount} {item.requestCount === 1 ? 'solicitud' : 'solicitudes'}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          )}

          {activeTrip && alertsOffline && (
            <View style={styles.staleBox}>
              <Text style={styles.staleTitle}>Sin conexión con alertas</Text>
              <Text style={styles.staleText}>
                Se reintentará automáticamente. Al reconectar verás solo paraderos futuros sin
                repetir avisos.
              </Text>
            </View>
          )}

          {/* Tarjeta de asignación */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Tu asignación</Text>
            <View style={styles.vehicleRow}>
              <View style={[styles.lineBadge, { backgroundColor: lineColor }]}>
                <Text style={styles.lineBadgeText}>
                  {assignment.vehicle.line?.code ?? 'BUS'}
                </Text>
              </View>
              <View style={styles.flex1}>
                <Text style={styles.cardTitle}>
                  {assignment.vehicle.code} · {assignment.vehicle.plate}
                </Text>
                <Text style={styles.cardSub}>{assignment.vehicle.line?.name}</Text>
              </View>
            </View>

            <View style={styles.metaGrid}>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>Horario del turno</Text>
                <Text style={styles.metaValue}>
                  {formatShortTime(assignment.shift.plannedStartAt)} -{' '}
                  {formatShortTime(assignment.shift.plannedEndAt)}
                </Text>
              </View>
              <View style={styles.metaItem}>
                <Text style={styles.metaLabel}>Estado operativo</Text>
                <Text style={styles.metaValue}>{assignment.vehicle.operationalStatus}</Text>
              </View>
            </View>
          </View>

          {/* Aviso de señal GPS atrasada */}
          {activeTrip && locationStale && (
            <View style={styles.staleBox}>
              <Text style={styles.staleTitle}>Ubicación atrasada</Text>
              <Text style={styles.staleText}>
                Se perdió la actualización de señal GPS. Última ubicación registrada a las{' '}
                {formatTime(lastUpdatedAt)} (
                {lastCoords
                  ? `${lastCoords.latitude.toFixed(5)}, ${lastCoords.longitude.toFixed(5)}`
                  : 'sin coordenadas'}
                ).
              </Text>
            </View>
          )}

          {/* Viaje en curso */}
          {activeTrip ? (
            <View style={styles.card}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>Viaje en curso</Text>
                <View style={styles.activePill}>
                  <Text style={styles.activePillText}>GPS activo</Text>
                </View>
              </View>

              <Text style={styles.cardTitle}>
                {activeTrip.route?.direction ?? 'Recorrido asignado'}
              </Text>
              <Text style={styles.muted}>
                {activeTrip.route?.origin} → {activeTrip.route?.destination}
              </Text>
              <Text style={styles.muted}>
                Inicio real: {formatTime(activeTrip.actualStartAt)} · Último GPS:{' '}
                {formatTime(lastUpdatedAt)}
              </Text>

              {activeTrip.stops.length > 0 && (
                <View style={styles.mapWrap}>
                  <OsmMap
                    height={280}
                    markers={mapMarkers}
                    vehicles={mapVehicles}
                    path={mapPath}
                    pathColor={lineColor}
                    markerColor={lineColor}
                    selectedColor={colors.accent}
                    textColor={colors.text}
                  />
                </View>
              )}

              <Pressable
                style={[styles.dangerBtn, submitting && styles.disabledBtn]}
                disabled={submitting}
                onPress={handleFinishPress}
              >
                <Text style={styles.dangerBtnText}>
                  {submitting ? 'Finalizando...' : 'Finalizar viaje'}
                </Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Viajes del turno</Text>

              {!isShiftActive && (
                <View style={styles.staleBox}>
                  <Text style={styles.staleTitle}>Turno aún no iniciado</Text>
                  <Text style={styles.staleText}>
                    Ve a la pestaña Turnos e inicia tu turno para poder comenzar los viajes.
                  </Text>
                </View>
              )}

              {assignment.trips.map((trip) => (
                <View key={trip.id} style={styles.tripRow}>
                  <View style={styles.flex1}>
                    <Text style={styles.tripTitle}>
                      {trip.sequence}. {trip.route?.direction ?? 'Recorrido'}
                    </Text>
                    <Text style={styles.muted}>
                      Planificado: {formatShortTime(trip.plannedStartAt)} -{' '}
                      {formatShortTime(trip.plannedEndAt)} · {TRIP_STATUS_LABELS[trip.status]}
                    </Text>
                  </View>
                </View>
              ))}

              {nextPendingTrip ? (
                <Pressable
                  style={[
                    styles.primaryBtn,
                    (submitting || !isShiftActive) && styles.disabledBtn,
                  ]}
                  disabled={submitting || !isShiftActive}
                  onPress={() => handleStartTrip(nextPendingTrip.id)}
                >
                  <Text style={styles.primaryBtnText}>
                    {submitting
                      ? 'Iniciando viaje...'
                      : `Iniciar viaje ${nextPendingTrip.sequence}`}
                  </Text>
                </Pressable>
              ) : (
                <Text style={styles.muted}>
                  Todos los viajes de este turno ya fueron completados.
                </Text>
              )}
            </View>
          )}
        </View>
      )}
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
    errorBox: {
      backgroundColor: colors.error,
      padding: 12,
      borderRadius: 10,
      marginBottom: 14,
    },
    errorText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
    infoBox: {
      backgroundColor: colors.primary,
      padding: 12,
      borderRadius: 10,
      marginBottom: 14,
    },
    infoText: { color: colors.onPrimary, fontWeight: '600', fontSize: 13 },
    alertBanner: {
      backgroundColor: colors.accent,
      borderRadius: 14,
      padding: 14,
      gap: 10,
    },
    alertBannerTitle: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
    alertBannerBadge: {
      color: '#FFFFFF',
      fontWeight: '700',
      fontSize: 12,
      backgroundColor: 'rgba(0,0,0,0.2)',
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 8,
    },
    alertRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: 'rgba(255,255,255,0.16)',
      padding: 10,
      borderRadius: 10,
    },
    alertStopName: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
    alertStopMeta: { color: '#FFFFFF', opacity: 0.9, fontSize: 11 },
    alertCountPill: {
      backgroundColor: '#FFFFFF',
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 8,
    },
    alertCountText: { color: colors.accent, fontWeight: '700', fontSize: 12 },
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
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 12,
    },
    sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
    muted: { fontSize: 13, color: colors.text, opacity: 0.75 },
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
    metaGrid: { flexDirection: 'row', gap: 10 },
    metaItem: {
      flex: 1,
      backgroundColor: colors.background,
      padding: 10,
      borderRadius: 10,
      gap: 2,
    },
    metaLabel: { fontSize: 11, fontWeight: '700', color: colors.primary },
    metaValue: { fontSize: 14, fontWeight: '700', color: colors.text },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    activePill: {
      backgroundColor: colors.primary,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: 8,
    },
    activePillText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
    mapWrap: {
      borderRadius: 12,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: colors.secondary,
    },
    tripRow: {
      flexDirection: 'row',
      alignItems: 'center',
      padding: 12,
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.secondary,
    },
    tripTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 14,
      borderRadius: 10,
      alignItems: 'center',
    },
    primaryBtnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
    dangerBtn: {
      backgroundColor: colors.error,
      paddingVertical: 14,
      borderRadius: 10,
      alignItems: 'center',
    },
    dangerBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
    disabledBtn: { opacity: 0.5 },
  });