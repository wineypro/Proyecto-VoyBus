import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getAdminLines, getAdminRoutes, getAdminVehicles } from '@/api/admin';
import type { AdminVehicle, OperationalStatus } from '@/api/admin';
import { useAsync } from '@/hooks/useAsync';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { VehicleFormModal } from './VehicleFormModal';
import { VehicleHistoryModal } from './VehicleHistoryModal';
import { VehicleStatusModal } from './VehicleStatusModal';
import { STATUS_LABEL } from './vehicleStatus';

// Carga vehículos, líneas y recorridos juntos: el formulario necesita los tres.
const loadAll = async () => {
  const [vehicles, lines, routes] = await Promise.all([getAdminVehicles(), getAdminLines(), getAdminRoutes()]);
  return { vehicles, lines, routes };
};

// ADM-02: lista de vehículos con buscador, crear, editar, cambio de estado e historial.
export function VehiclesPanel() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { data, error, loading, reload } = useAsync(loadAll);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<{ vehicle: AdminVehicle | null } | null>(null);
  const [statusVehicle, setStatusVehicle] = useState<AdminVehicle | null>(null);
  const [historyVehicle, setHistoryVehicle] = useState<AdminVehicle | null>(null);

  const handleSaved = async () => {
    setForm(null);
    setStatusVehicle(null);
    await reload();
  };

  if (loading && !data) return <ActivityIndicator style={styles.loader} color={colors.primary} />;

  if (error && !data) {
    return (
      <View style={styles.card}>
        <Text style={styles.errorText}>{error}</Text>
        <Pressable style={styles.secondaryButton} onPress={reload}>
          <Text style={styles.secondaryButtonText}>Reintentar</Text>
        </Pressable>
      </View>
    );
  }

  const badgeStyle = (s: OperationalStatus) =>
    s === 'operativo'
      ? styles.badgeOk
      : s === 'operativo con observaciones'
        ? styles.badgeWarn
        : s === 'en mantenimiento'
          ? styles.badgeOff
          : styles.badgeDanger;

  const term = search.trim().toLowerCase();
  const all = data?.vehicles ?? [];
  const vehicles = term
    ? all.filter(
        (v) =>
          v.code.toLowerCase().includes(term) ||
          v.plate.toLowerCase().includes(term) ||
          (v.lineCode ?? '').toLowerCase().includes(term),
      )
    : all;

  return (
    <View style={styles.wrapper}>
      <Pressable style={styles.primaryButton} onPress={() => setForm({ vehicle: null })}>
        <Text style={styles.primaryButtonText}>+ Nuevo vehículo</Text>
      </Pressable>

      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder="Buscar por código, patente o línea"
        placeholderTextColor={colors.text + '88'}
        autoCorrect={false}
      />

      <VehicleFormModal
        visible={form !== null}
        vehicle={form?.vehicle ?? null}
        lines={data?.lines ?? []}
        routes={data?.routes ?? []}
        onClose={() => setForm(null)}
        onSaved={handleSaved}
      />
      <VehicleStatusModal vehicle={statusVehicle} onClose={() => setStatusVehicle(null)} onSaved={handleSaved} />
      <VehicleHistoryModal vehicle={historyVehicle} onClose={() => setHistoryVehicle(null)} />

      {vehicles.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>
            {all.length === 0 ? 'Todavía no hay vehículos registrados.' : 'Ningún vehículo coincide con la búsqueda.'}
          </Text>
        </View>
      ) : null}

      {vehicles.map((v) => (
        <View key={v.id} style={styles.card}>
          <View style={styles.rowTop}>
            <View style={[styles.codeChip, { backgroundColor: v.lineColor ?? colors.primary }]}>
              <Text style={styles.codeChipText}>{v.code}</Text>
            </View>
            <View style={styles.rowTitle}>
              <Text style={styles.name}>{`${v.plate} · ${v.capacity} pasajeros`}</Text>
              <Text style={styles.muted}>{`${v.lineCode ?? '—'} · ${v.direction ?? 'Sin recorrido'}`}</Text>
              <Text style={styles.muted}>
                {v.currentDriver
                  ? `Conductor: ${v.currentDriver.name} (${v.currentDriver.driverCode})`
                  : 'Sin conductor asignado'}
              </Text>
            </View>
          </View>

          <View style={styles.badges}>
            <Text style={[styles.badge, badgeStyle(v.operationalStatus)]}>{STATUS_LABEL[v.operationalStatus]}</Text>
            <Text style={styles.badgeInfo}>{v.inService ? 'En circulación' : 'Fuera de circulación'}</Text>
            {v.incidentsCount > 0 ? (
              <Text style={styles.badgeInfo}>
                {v.incidentsCount === 1 ? '1 incidente' : `${v.incidentsCount} incidentes`}
              </Text>
            ) : null}
          </View>

          <View style={styles.actions}>
            <Pressable style={styles.secondaryButton} onPress={() => setForm({ vehicle: v })}>
              <Text style={styles.secondaryButtonText}>Editar</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={() => setStatusVehicle(v)}>
              <Text style={styles.secondaryButtonText}>Cambiar estado</Text>
            </Pressable>
            <Pressable style={styles.secondaryButton} onPress={() => setHistoryVehicle(v)}>
              <Text style={styles.secondaryButtonText}>Historial</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    wrapper: { gap: 12 },
    loader: { marginTop: 30 },
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 10,
    },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowTitle: { flex: 1, gap: 2 },
    codeChip: { minWidth: 64, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10, alignItems: 'center' },
    codeChipText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
    name: { fontSize: 15, fontWeight: '700', color: colors.text },
    muted: { fontSize: 13, color: colors.text, opacity: 0.75 },
    search: {
      backgroundColor: colors.white,
      borderColor: colors.secondary,
      borderWidth: 1,
      borderRadius: 8,
      padding: 12,
      color: colors.text,
    },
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
    badgeWarn: { backgroundColor: colors.accent, color: colors.onAccent },
    badgeOff: { backgroundColor: colors.secondary, color: colors.text },
    badgeDanger: { backgroundColor: colors.error, color: '#FFFFFF' },
    badgeInfo: { fontSize: 12, color: colors.text, opacity: 0.75 },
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
    primaryButton: { paddingVertical: 12, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center' },
    primaryButtonText: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
    errorText: { color: colors.error, fontSize: 14 },
  });