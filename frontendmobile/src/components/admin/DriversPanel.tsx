import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getAdminDrivers, setAdminDriverStatus } from '@/api/admin';
import type { AdminDriver } from '@/api/admin';
import { useAsync } from '@/hooks/useAsync';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { confirmAction } from './confirm';
import { DriverFormModal } from './DriverFormModal';

// ADM-02: lista de conductores con buscador, crear, editar y activar/desactivar.
export function DriversPanel() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { data, error, loading, reload } = useAsync(getAdminDrivers);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<{ driver: AdminDriver | null } | null>(null);

  const handleSaved = async () => {
    setForm(null);
    await reload();
  };

  const toggleEnabled = async (driver: AdminDriver) => {
    const enabling = !driver.isActive;
    const ok = await confirmAction(
      enabling ? 'Activar conductor' : 'Desactivar conductor',
      enabling
        ? `${driver.name} podrá volver a iniciar sesión y recibir turnos.`
        : `${driver.name} no podrá iniciar sesión, se cerrarán sus sesiones abiertas y no podrá recibir nuevos turnos.`,
      enabling ? 'Activar' : 'Desactivar',
    );
    if (!ok) return;
    setBusyId(driver.id);
    setActionError(null);
    try {
      await setAdminDriverStatus(driver.id, enabling);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No se pudo completar la acción');
    } finally {
      setBusyId(null);
    }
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

  const term = search.trim().toLowerCase();
  const all = data ?? [];
  const drivers = term
    ? all.filter(
        (d) =>
          d.name.toLowerCase().includes(term) ||
          d.driverCode.toLowerCase().includes(term) ||
          d.email.toLowerCase().includes(term),
      )
    : all;

  return (
    <View style={styles.wrapper}>
      <Pressable style={styles.primaryButton} onPress={() => setForm({ driver: null })}>
        <Text style={styles.primaryButtonText}>+ Nuevo conductor</Text>
      </Pressable>

      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder="Buscar por nombre, código o correo"
        placeholderTextColor={colors.text + '88'}
        autoCorrect={false}
      />

      <DriverFormModal
        visible={form !== null}
        driver={form?.driver ?? null}
        onClose={() => setForm(null)}
        onSaved={handleSaved}
      />

      {actionError ? <Text style={styles.errorBanner}>{actionError}</Text> : null}

      {drivers.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>
            {all.length === 0 ? 'Todavía no hay conductores registrados.' : 'Ningún conductor coincide con la búsqueda.'}
          </Text>
        </View>
      ) : null}

      {drivers.map((driver) => {
        const busy = busyId === driver.id;
        return (
          <View key={driver.id} style={[styles.card, !driver.isActive && styles.cardDisabled]}>
            <View style={styles.rowTop}>
              <View style={styles.codeChip}>
                <Text style={styles.codeChipText}>{driver.driverCode}</Text>
              </View>
              <View style={styles.rowTitle}>
                <Text style={styles.name}>{driver.name}</Text>
                <Text style={styles.muted}>{driver.email}</Text>
                {driver.phone ? <Text style={styles.muted}>{driver.phone}</Text> : null}
              </View>
            </View>

            <View style={styles.badges}>
              {driver.isActive ? (
                <Text style={[styles.badge, styles.badgeOk]}>Activo</Text>
              ) : (
                <Text style={[styles.badge, styles.badgeOff]}>Desactivado</Text>
              )}
            </View>

            <View style={styles.actions}>
              <Pressable
                style={[styles.secondaryButton, busy && styles.buttonBusy]}
                disabled={busy}
                onPress={() => setForm({ driver })}
              >
                <Text style={styles.secondaryButtonText}>Editar</Text>
              </Pressable>
              <Pressable
                style={[styles.secondaryButton, busy && styles.buttonBusy]}
                disabled={busy}
                onPress={() => toggleEnabled(driver)}
              >
                <Text style={styles.secondaryButtonText}>{driver.isActive ? 'Desactivar' : 'Activar'}</Text>
              </Pressable>
            </View>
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
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 10,
    },
    cardDisabled: { opacity: 0.65 },
    rowTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    rowTitle: { flex: 1, gap: 2 },
    codeChip: {
      minWidth: 64,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 10,
      alignItems: 'center',
      backgroundColor: colors.primary,
    },
    codeChipText: { color: colors.onPrimary, fontWeight: '800', fontSize: 13 },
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
    badgeOff: { backgroundColor: colors.secondary, color: colors.text },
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
    buttonBusy: { opacity: 0.5 },
    primaryButton: { paddingVertical: 12, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center' },
    primaryButtonText: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
    errorText: { color: colors.error, fontSize: 14 },
    errorBanner: {
      color: colors.error,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: 10,
      padding: 12,
      fontSize: 13,
    },
  });