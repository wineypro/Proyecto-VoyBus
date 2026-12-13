import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { getAdminDrivers, getAdminRoutes, getAdminShifts, getAdminVehicles } from '@/api/admin';
import type { AdminDriver, AdminRoute, AdminShift, AdminVehicle } from '@/api/admin';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { CancelShiftModal } from './CancelShiftModal';
import { ShiftFormModal } from './ShiftFormModal';
import { addDays, dayBounds, formatDayLabel, formatTime, toDateInput } from './shiftTime';

type Catalog = { drivers: AdminDriver[]; vehicles: AdminVehicle[]; routes: AdminRoute[] };

const STATUS_LABEL: Record<string, string> = {
  scheduled: 'Programado',
  in_progress: 'En curso',
  completed: 'Completado',
  cancelled: 'Cancelado',
};
const TRIP_LABEL: Record<string, string> = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  completed: 'Finalizado',
};

// ADM-03: turnos del día con crear, modificar y cancelar.
export function ShiftsPanel() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [day, setDay] = useState(() => new Date());
  const [shifts, setShifts] = useState<AdminShift[] | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<{ shift: AdminShift | null } | null>(null);
  const [cancelShift, setCancelShift] = useState<AdminShift | null>(null);

  const dayKey = toDateInput(day);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { from, to } = dayBounds(day);
      const [list, drivers, vehicles, routes] = await Promise.all([
        getAdminShifts(from, to),
        getAdminDrivers(),
        getAdminVehicles(),
        getAdminRoutes(),
      ]);
      setShifts(list);
      setCatalog({ drivers, vehicles, routes });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar los turnos');
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dayKey]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaved = async () => {
    setForm(null);
    setCancelShift(null);
    await load();
  };

  const effectiveStatus = (s: AdminShift) =>
    s.status === 'scheduled' && s.trips.some((t) => t.status === 'in_progress') ? 'in_progress' : s.status;

  return (
    <View style={styles.wrapper}>
      <Pressable style={styles.primaryButton} onPress={() => setForm({ shift: null })}>
        <Text style={styles.primaryButtonText}>+ Nuevo turno</Text>
      </Pressable>

      <View style={styles.dayNav}>
        <Pressable style={styles.navButton} onPress={() => setDay(addDays(day, -1))} accessibilityLabel="Día anterior">
          <Text style={styles.navButtonText}>◀</Text>
        </Pressable>
        <View style={styles.dayCenter}>
          <Text style={styles.dayLabel}>{formatDayLabel(day)}</Text>
          {dayKey !== toDateInput(new Date()) ? (
            <Pressable onPress={() => setDay(new Date())}>
              <Text style={styles.today}>Ir a hoy</Text>
            </Pressable>
          ) : (
            <Text style={styles.muted}>Hoy</Text>
          )}
        </View>
        <Pressable style={styles.navButton} onPress={() => setDay(addDays(day, 1))} accessibilityLabel="Día siguiente">
          <Text style={styles.navButtonText}>▶</Text>
        </Pressable>
      </View>

      <ShiftFormModal
        visible={form !== null}
        shift={form?.shift ?? null}
        defaultDate={dayKey}
        drivers={catalog?.drivers ?? []}
        vehicles={catalog?.vehicles ?? []}
        routes={catalog?.routes ?? []}
        onClose={() => setForm(null)}
        onSaved={handleSaved}
      />
      <CancelShiftModal shift={cancelShift} onClose={() => setCancelShift(null)} onSaved={handleSaved} />

      {loading && !shifts ? <ActivityIndicator style={styles.loader} color={colors.primary} /> : null}

      {error ? (
        <View style={styles.card}>
          <Text style={styles.errorText}>{error}</Text>
          <Pressable style={styles.secondaryButton} onPress={load}>
            <Text style={styles.secondaryButtonText}>Reintentar</Text>
          </Pressable>
        </View>
      ) : null}

      {!error && shifts && shifts.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>No hay turnos para este día.</Text>
        </View>
      ) : null}

      {(shifts ?? []).map((s) => {
        const status = effectiveStatus(s);
        const cancelled = s.status === 'cancelled';
        return (
          <View key={s.id} style={[styles.card, cancelled && styles.cardDisabled]}>
            <View style={styles.rowTop}>
              <Text style={styles.time}>{`${formatTime(s.plannedStartAt)} – ${formatTime(s.plannedEndAt)}`}</Text>
              <Text
                style={[
                  styles.badge,
                  status === 'in_progress' ? styles.badgeWarn : cancelled ? styles.badgeOff : styles.badgeOk,
                ]}
              >
                {STATUS_LABEL[status] ?? status}
              </Text>
            </View>

            <View style={styles.rowTop}>
              {s.vehicle ? (
                <View style={[styles.codeChip, { backgroundColor: s.vehicle.lineColor ?? colors.primary }]}>
                  <Text style={styles.codeChipText}>{s.vehicle.code}</Text>
                </View>
              ) : null}
              <View style={styles.flex}>
                <Text style={styles.name}>{s.driver ? `${s.driver.name} (${s.driver.driverCode})` : 'Sin conductor'}</Text>
                <Text style={styles.muted}>{s.vehicle ? `${s.vehicle.plate} · ${s.vehicle.lineCode ?? '—'}` : ''}</Text>
              </View>
            </View>

            {s.trips.map((t) => (
              <View key={t.id} style={styles.tripRow}>
                <Text style={styles.tripTime}>{`${formatTime(t.plannedStartAt)}–${formatTime(t.plannedEndAt)}`}</Text>
                <Text style={styles.tripText}>{`${t.sequence}. ${t.direction ?? ''}`}</Text>
                <Text style={styles.tripStatus}>{TRIP_LABEL[t.status] ?? t.status}</Text>
              </View>
            ))}

            {cancelled && s.justification ? <Text style={styles.muted}>{`Motivo: ${s.justification}`}</Text> : null}

            {s.editable ? (
              <View style={styles.actions}>
                <Pressable style={styles.secondaryButton} onPress={() => setForm({ shift: s })}>
                  <Text style={styles.secondaryButtonText}>Modificar</Text>
                </Pressable>
                <Pressable style={styles.dangerButton} onPress={() => setCancelShift(s)}>
                  <Text style={styles.dangerButtonText}>Cancelar turno</Text>
                </Pressable>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    wrapper: { gap: 12 },
    loader: { marginTop: 30 },
    flex: { flex: 1 },
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 8,
    },
    cardDisabled: { opacity: 0.65 },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    time: { flex: 1, fontSize: 17, fontWeight: '800', color: colors.text },
    codeChip: { minWidth: 64, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, alignItems: 'center' },
    codeChipText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    name: { fontSize: 14, fontWeight: '700', color: colors.text },
    muted: { fontSize: 13, color: colors.text, opacity: 0.75 },
    dayNav: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    dayCenter: { flex: 1, alignItems: 'center' },
    dayLabel: { fontSize: 15, fontWeight: '800', color: colors.text },
    today: { fontSize: 12, fontWeight: '700', color: colors.primary },
    navButton: {
      width: 44,
      height: 44,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    navButtonText: { color: colors.primary, fontSize: 16, fontWeight: '800' },
    badge: {
      fontSize: 12,
      fontWeight: '700',
      paddingVertical: 4,
      paddingHorizontal: 10,
      borderRadius: 999,
      overflow: 'hidden',
    },
    badgeOk: { backgroundColor: colors.primary, color: colors.onPrimary },
    badgeWarn: { backgroundColor: colors.accent, color: colors.onAccent },
    badgeOff: { backgroundColor: colors.secondary, color: colors.text },
    tripRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingVertical: 6,
      borderTopWidth: 1,
      borderTopColor: colors.secondary,
    },
    tripTime: { fontSize: 12, fontWeight: '800', color: colors.text, width: 82 },
    tripText: { flex: 1, fontSize: 12, color: colors.text },
    tripStatus: { fontSize: 11, color: colors.text, opacity: 0.75 },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    secondaryButton: {
      paddingVertical: 9,
      paddingHorizontal: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      alignItems: 'center',
    },
    secondaryButtonText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
    dangerButton: {
      paddingVertical: 9,
      paddingHorizontal: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.error,
      alignItems: 'center',
    },
    dangerButtonText: { color: colors.error, fontWeight: '700', fontSize: 13 },
    primaryButton: { paddingVertical: 12, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center' },
    primaryButtonText: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
    errorText: { color: colors.error, fontSize: 14 },
  });