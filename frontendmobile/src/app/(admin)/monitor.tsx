import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getMonitorVehicle, getMonitorVehicles } from '@/api/admin';
import type { MonitorVehicle, MonitorVehicleDetail as Detail } from '@/api/admin';
import { AdminNav } from '@/components/AdminNav';
import { MonitorVehicleDetail } from '@/components/admin/MonitorVehicleDetail';
import { OsmMap } from '@/components/OsmMap';
import type { MapVehicle } from '@/components/OsmMap';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

const REFRESH_MS = 8000;
const pad = (n: number) => String(n).padStart(2, '0');

// ADM-04: monitoreo de vehículos en circulación (solo lectura).
export default function AdminMonitorScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [vehicles, setVehicles] = useState<MonitorVehicle[] | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const selectedRef = useRef<number | null>(null);
  selectedRef.current = selectedId;

  const refresh = useCallback(async () => {
    try {
      const list = await getMonitorVehicles();
      setVehicles(list);
      setUpdatedAt(new Date());
      setError(null);
      const id = selectedRef.current;
      if (id !== null) {
        if (list.some((v) => v.id === id)) {
          setDetail(await getMonitorVehicle(id));
        } else {
          // El vehículo terminó su viaje y ya no circula.
          setSelectedId(null);
          setDetail(null);
        }
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el monitoreo');
    }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    return () => clearInterval(timer);
  }, [refresh]);

  const select = async (id: number) => {
    setSelectedId(id);
    setDetail(null);
    try {
      setDetail(await getMonitorVehicle(id));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el detalle');
    }
  };

  const mapVehicles: MapVehicle[] = (vehicles ?? []).map((v) => ({
    id: v.id,
    code: v.code,
    lineCode: v.lineCode ?? '',
    color: v.lineColor ?? colors.primary,
    latitude: v.latitude,
    longitude: v.longitude,
  }));

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <AdminNav active="monitor" />

      <Text style={styles.title}>Monitoreo</Text>
      <Text style={styles.subtitle}>
        Vehículos en circulación. Se actualiza solo cada {REFRESH_MS / 1000} segundos.
        {updatedAt
          ? ` Última consulta: ${pad(updatedAt.getHours())}:${pad(updatedAt.getMinutes())}:${pad(updatedAt.getSeconds())}.`
          : ''}
      </Text>

      {error ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.retry} onPress={refresh}>
            <Text style={styles.retryText}>Reintentar</Text>
          </Pressable>
        </View>
      ) : null}

      {!vehicles && !error ? <ActivityIndicator style={styles.loader} color={colors.primary} /> : null}

      {vehicles ? (
        <>
          <View style={styles.mapBox}>
            <OsmMap
              markers={[]}
              vehicles={mapVehicles}
              markerColor={colors.primary}
              selectedColor={colors.accent}
              textColor={colors.text}
              height={300}
              onSelectVehicle={select}
            />
          </View>

          {vehicles.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.muted}>No hay vehículos en circulación en este momento.</Text>
            </View>
          ) : null}

          {detail ? (
            <MonitorVehicleDetail
              detail={detail}
              onClose={() => {
                setSelectedId(null);
                setDetail(null);
              }}
            />
          ) : selectedId !== null ? (
            <ActivityIndicator style={styles.loader} color={colors.primary} />
          ) : null}

          {vehicles.map((v) => (
            <Pressable
              key={v.id}
              style={[styles.card, selectedId === v.id && styles.cardSelected]}
              onPress={() => select(v.id)}
            >
              <View style={styles.rowTop}>
                <View style={[styles.chip, { backgroundColor: v.lineColor ?? colors.primary }]}>
                  <Text style={styles.chipText}>{v.code}</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.name}>{`${v.lineCode ?? '—'} · ${v.direction ?? 'Sin recorrido'}`}</Text>
                  <Text style={styles.muted}>
                    {v.driver ? `${v.driver.name} (${v.driver.driverCode})` : 'Sin conductor asignado ahora'}
                  </Text>
                </View>
              </View>
              <View style={styles.badges}>
                <Text style={[styles.badge, v.onTrip ? styles.badgeOk : styles.badgeOff]}>
                  {v.onTrip ? 'En viaje' : 'Sin viaje en curso'}
                </Text>
                {v.locationStale ? <Text style={[styles.badge, styles.badgeWarn]}>Ubicación atrasada</Text> : null}
                {v.pendingRequests > 0 ? (
                  <Text style={styles.badgeInfo}>
                    {v.pendingRequests === 1 ? '1 solicitud de parada' : `${v.pendingRequests} solicitudes de parada`}
                  </Text>
                ) : null}
              </View>
            </Pressable>
          ))}
        </>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingTop: 50, paddingBottom: 40, gap: 12 },
    title: { fontSize: 24, fontWeight: '700', color: colors.primary },
    subtitle: { fontSize: 13, color: colors.text, opacity: 0.8 },
    loader: { marginTop: 24 },
    flex: { flex: 1 },
    mapBox: { height: 300, borderRadius: 14, overflow: 'hidden', borderWidth: 1, borderColor: colors.secondary },
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 8,
    },
    cardSelected: { borderColor: colors.accent, borderWidth: 2 },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    chip: { minWidth: 64, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, alignItems: 'center' },
    chipText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    name: { fontSize: 14, fontWeight: '700', color: colors.text },
    muted: { fontSize: 13, color: colors.text, opacity: 0.75 },
    badges: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
    badge: {
      fontSize: 12,
      fontWeight: '700',
      paddingVertical: 4,
      paddingHorizontal: 10,
      borderRadius: 999,
      overflow: 'hidden',
    },
    badgeOk: { backgroundColor: colors.primary, color: colors.onPrimary },
    badgeOff: { backgroundColor: colors.secondary, color: colors.text },
    badgeWarn: { backgroundColor: colors.accent, color: colors.onAccent },
    badgeInfo: { fontSize: 12, color: colors.text, opacity: 0.75 },
    errorBox: {
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: 10,
      padding: 12,
      gap: 8,
    },
    errorText: { color: colors.error, fontSize: 13 },
    retry: {
      alignSelf: 'flex-start',
      paddingVertical: 8,
      paddingHorizontal: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    retryText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
  });