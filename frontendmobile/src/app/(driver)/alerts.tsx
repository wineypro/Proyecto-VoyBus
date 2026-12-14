import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { DriverAlertsResponse, getDriverAlerts } from '@/api/driver';
import { DriverNav } from '@/components/DriverNav';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';
import { playStopAlertSound } from '@/utils/alertSound';

const POLL_MS = 4000;

function formatTime(iso?: string | null) {
  if (!iso) return '--:--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--:--';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export default function DriverAlertsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<DriverAlertsResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const seenRequestIdsRef = useRef<Set<number>>(new Set());

  const fetchAlerts = useCallback(async (isInitial = false) => {
    if (isInitial) setLoading(true);
    try {
      const res = await getDriverAlerts();
      setData(res);
      setErrorMsg(null);

      let hasNew = false;
      for (const alert of res.alerts) {
        for (const reqId of alert.requestIds) {
          if (!seenRequestIdsRef.current.has(reqId)) {
            seenRequestIdsRef.current.add(reqId);
            hasNew = true;
          }
        }
      }

      if (hasNew && !isInitial) {
        playStopAlertSound();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Sin conexión. Se reintentará automáticamente al recuperar señal.',
      );
    } finally {
      if (isInitial) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAlerts(true);
    const timer = setInterval(() => fetchAlerts(false), POLL_MS);
    return () => clearInterval(timer);
  }, [fetchAlerts]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <DriverNav active="alerts" />

      <View style={styles.headerRow}>
        <View style={styles.flex1}>
          <Text style={styles.title}>Alertas de parada</Text>
          <Text style={styles.subtitle}>
            Actualización automática cada {POLL_MS / 1000}s · Última:{' '}
            {formatTime(data?.checkedAt)}
          </Text>
        </View>
        <Pressable style={styles.soundBtn} onPress={playStopAlertSound}>
          <Text style={styles.soundBtnText}>Probar aviso</Text>
        </Pressable>
      </View>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>Consultando solicitudes...</Text>
        </View>
      ) : !data?.activeTripId ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Sin viaje en curso</Text>
          <Text style={styles.muted}>
            Inicia un viaje en la pestaña Inicio para recibir solicitudes de parada en tiempo real.
          </Text>
        </View>
      ) : data.alerts.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Sin solicitudes pendientes</Text>
          <Text style={styles.muted}>
            No hay paraderos futuros con solicitudes activas en este momento.
            {data.currentStopSequence !== null
              ? ` Paradero actual de referencia: #${data.currentStopSequence}.`
              : ''}
          </Text>
        </View>
      ) : (
        <View style={styles.listGap}>
          <View style={styles.summaryCard}>
            <Text style={styles.summaryTitle}>
              {data.totalRequests}{' '}
              {data.totalRequests === 1 ? 'solicitud pendiente' : 'solicitudes pendientes'} en{' '}
              {data.alerts.length} {data.alerts.length === 1 ? 'paradero' : 'paraderos'}
            </Text>
            {data.currentStopSequence !== null && (
              <Text style={styles.summarySub}>
                Referencia actual del bus: paradero #{data.currentStopSequence}
              </Text>
            )}
          </View>

          {data.alerts.map((alert, idx) => (
            <View
              key={alert.stopId}
              style={[styles.alertCard, idx === 0 && styles.nextAlertCard]}
            >
              <View style={styles.seqBadge}>
                <Text style={styles.seqBadgeText}>#{alert.stopSequence}</Text>
              </View>
              <View style={styles.flex1}>
                <Text style={styles.stopName}>{alert.stopName}</Text>
                <Text style={styles.muted}>
                  {alert.stopCode} · Última solicitud: {formatTime(alert.latestRequestedAt)}
                </Text>
              </View>
              <View style={styles.countBadge}>
                <Text style={styles.countText}>{alert.requestCount}</Text>
                <Text style={styles.countLabel}>
                  {alert.requestCount === 1 ? 'pasajero' : 'pasajeros'}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingTop: 50, paddingBottom: 40 },
    headerRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 16 },
    flex1: { flex: 1 },
    title: { fontSize: 24, fontWeight: '700', color: colors.primary, marginBottom: 2 },
    subtitle: { fontSize: 12, color: colors.text, opacity: 0.75 },
    soundBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 10,
    },
    soundBtnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 12 },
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
      padding: 16,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 8,
    },
    sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
    muted: { fontSize: 13, color: colors.text, opacity: 0.75 },
    listGap: { gap: 12 },
    summaryCard: {
      backgroundColor: colors.primary,
      borderRadius: 12,
      padding: 14,
      gap: 4,
    },
    summaryTitle: { color: colors.onPrimary, fontWeight: '700', fontSize: 15 },
    summarySub: { color: colors.onPrimary, opacity: 0.9, fontSize: 12 },
    alertCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.secondary,
    },
    nextAlertCard: {
      borderColor: colors.accent,
      borderWidth: 2,
    },
    seqBadge: {
      minWidth: 42,
      paddingVertical: 8,
      paddingHorizontal: 8,
      borderRadius: 10,
      backgroundColor: colors.background,
      alignItems: 'center',
    },
    seqBadgeText: { color: colors.primary, fontWeight: '700', fontSize: 14 },
    stopName: { fontSize: 15, fontWeight: '700', color: colors.text },
    countBadge: {
      minWidth: 64,
      backgroundColor: colors.accent,
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 10,
      alignItems: 'center',
    },
    countText: { color: '#FFFFFF', fontWeight: '700', fontSize: 16 },
    countLabel: { color: '#FFFFFF', fontSize: 10, fontWeight: '600' },
  });