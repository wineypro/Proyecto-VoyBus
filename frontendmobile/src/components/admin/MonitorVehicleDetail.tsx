import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { MonitorVehicleDetail as Detail } from '@/api/admin';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { STATUS_LABEL, formatDateTime } from './vehicleStatus';

const TRIP_LABEL: Record<string, string> = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  completed: 'Finalizado',
};

const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
const hhmmss = (iso: string) => {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

type Props = {
  detail: Detail;
  onClose: () => void;
};

// ADM-04: detalle de un vehículo en circulación.
export function MonitorVehicleDetail({ detail, onClose }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={[styles.chip, { backgroundColor: detail.lineColor ?? colors.primary }]}>
          <Text style={styles.chipText}>{detail.code}</Text>
        </View>
        <View style={styles.flex}>
          <Text style={styles.title}>{`${detail.plate} · ${detail.capacity} pasajeros`}</Text>
          <Text style={styles.muted}>{STATUS_LABEL[detail.operationalStatus]}</Text>
        </View>
        <Pressable onPress={onClose} accessibilityLabel="Cerrar detalle">
          <Text style={styles.close}>✕</Text>
        </Pressable>
      </View>

      {detail.locationStale ? (
        <View style={styles.staleBox}>
          <Text style={styles.staleTitle}>Ubicación atrasada</Text>
          <Text style={styles.staleText}>
            {detail.lastReportedAt
              ? `Última actualización: ${hhmmss(detail.lastReportedAt)}. La falta de señal no indica que el conductor esté ausente ni que el viaje haya terminado.`
              : 'Este vehículo aún no ha informado su ubicación.'}
          </Text>
        </View>
      ) : (
        <Text style={styles.ok}>
          {detail.lastReportedAt ? `Ubicación al día · actualizada a las ${hhmmss(detail.lastReportedAt)}` : ''}
        </Text>
      )}
      <Text style={styles.muted}>{`Posición: ${detail.latitude.toFixed(5)}, ${detail.longitude.toFixed(5)}`}</Text>

      <Text style={styles.section}>Conductor y turno</Text>
      <Text style={styles.body}>
        {detail.driver ? `${detail.driver.name} (${detail.driver.driverCode})` : 'Sin conductor asignado ahora'}
      </Text>
      {detail.shift ? (
        <>
          <Text style={styles.muted}>{`Turno ${hhmm(detail.shift.plannedStartAt)} – ${hhmm(detail.shift.plannedEndAt)}`}</Text>
          {detail.shift.trips.map((t) => (
            <View key={t.id} style={styles.row}>
              <Text style={styles.rowTime}>{`${hhmm(t.plannedStartAt)}–${hhmm(t.plannedEndAt)}`}</Text>
              <Text style={styles.rowText}>{`${t.sequence}. ${t.direction ?? ''}`}</Text>
              <Text style={styles.rowStatus}>{TRIP_LABEL[t.status] ?? t.status}</Text>
            </View>
          ))}
        </>
      ) : (
        <Text style={styles.muted}>No tiene un turno vigente en este momento.</Text>
      )}

      <Text style={styles.section}>Línea y recorrido</Text>
      <Text style={styles.body}>{`${detail.lineCode ?? '—'} · ${detail.direction ?? 'Sin recorrido'}`}</Text>
      <Text style={styles.muted}>
        {`${detail.passengersOnBoard} pasajero(s) vinculado(s) · ${detail.pendingRequests} solicitud(es) de parada pendiente(s)`}
      </Text>

      <Text style={styles.section}>Paraderos</Text>
      {detail.stops.length === 0 ? <Text style={styles.muted}>El recorrido no tiene paraderos.</Text> : null}
      {detail.stops.map((s) => (
        <View key={s.stopId} style={[styles.row, s.pendingRequests > 0 && styles.rowPending]}>
          <Text style={styles.rowTime}>{`${s.sequence}`}</Text>
          <Text style={styles.rowText}>{`${s.code} · ${s.name}`}</Text>
          {s.pendingRequests > 0 ? (
            <Text style={styles.pendingBadge}>
              {s.pendingRequests === 1 ? '1 solicitud' : `${s.pendingRequests} solicitudes`}
            </Text>
          ) : null}
        </View>
      ))}

      <Text style={styles.section}>Incidencias informadas</Text>
      {detail.incidents.length === 0 ? <Text style={styles.muted}>Sin incidencias informadas.</Text> : null}
      {detail.incidents.map((i) => (
        <View key={i.id} style={styles.incident}>
          <Text style={styles.body}>{i.description}</Text>
          <Text style={styles.muted}>
            {formatDateTime(i.reportedAt)}
            {i.driver ? ` · ${i.driver.name}` : ''}
          </Text>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.primary,
      gap: 6,
    },
    flex: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    chip: { minWidth: 64, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, alignItems: 'center' },
    chipText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    title: { fontSize: 15, fontWeight: '800', color: colors.text },
    close: { fontSize: 18, color: colors.text, padding: 6 },
    section: { fontSize: 14, fontWeight: '800', color: colors.primary, marginTop: 10 },
    body: { fontSize: 14, fontWeight: '600', color: colors.text },
    muted: { fontSize: 12, color: colors.text, opacity: 0.75 },
    ok: { fontSize: 12, fontWeight: '700', color: colors.primary },
    staleBox: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.accent,
      borderRadius: 10,
      padding: 10,
      gap: 2,
    },
    staleTitle: { fontSize: 13, fontWeight: '800', color: colors.text },
    staleText: { fontSize: 12, color: colors.text },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 6,
      borderTopWidth: 1,
      borderTopColor: colors.secondary,
    },
    rowPending: { backgroundColor: colors.background },
    rowTime: { width: 82, fontSize: 12, fontWeight: '800', color: colors.text },
    rowText: { flex: 1, fontSize: 12, color: colors.text },
    rowStatus: { fontSize: 11, color: colors.text, opacity: 0.75 },
    pendingBadge: {
      fontSize: 11,
      fontWeight: '800',
      paddingVertical: 3,
      paddingHorizontal: 8,
      borderRadius: 999,
      overflow: 'hidden',
      backgroundColor: colors.accent,
      color: colors.onAccent,
    },
    incident: {
      borderWidth: 1,
      borderColor: colors.secondary,
      borderRadius: 10,
      padding: 10,
      gap: 2,
    },
  });