import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getAdminStops, setAdminStopStatus } from '@/api/admin';
import type { AdminStop } from '@/api/admin';
import { useAsync } from '@/hooks/useAsync';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { confirmAction } from './confirm';
import { StopFormModal } from './StopFormModal';

// ADM-01: lista de paraderos con buscador, crear, editar y activar/desactivar.
export function StopsPanel() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { data, error, loading, reload } = useAsync(getAdminStops);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  // Formulario: null = cerrado; { stop: null } = crear; { stop } = editar.
  const [form, setForm] = useState<{ stop: AdminStop | null } | null>(null);

  const handleSaved = async () => {
    setForm(null);
    await reload();
  };

  const toggleEnabled = async (stop: AdminStop) => {
    const enabling = !stop.isActive;
    const ok = await confirmAction(
      enabling ? 'Activar paradero' : 'Desactivar paradero',
      enabling
        ? `${stop.code} podrá volver a usarse en nuevos recorridos.`
        : `${stop.code} no podrá usarse en nuevos recorridos. Los recorridos que ya lo tienen no cambian.`,
      enabling ? 'Activar' : 'Desactivar',
    );
    if (!ok) return;
    setBusyId(stop.id);
    setActionError(null);
    try {
      await setAdminStopStatus(stop.id, enabling);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No se pudo completar la acción');
    } finally {
      setBusyId(null);
    }
  };

  if (loading && !data) {
    return <ActivityIndicator style={styles.loader} color={colors.primary} />;
  }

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
  const stops = term
    ? all.filter((s) => s.code.toLowerCase().includes(term) || s.name.toLowerCase().includes(term))
    : all;

  return (
    <View style={styles.wrapper}>
      <Pressable style={styles.primaryButton} onPress={() => setForm({ stop: null })}>
        <Text style={styles.primaryButtonText}>+ Nuevo paradero</Text>
      </Pressable>

      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder="Buscar por código o nombre"
        placeholderTextColor={colors.text + '88'}
        autoCorrect={false}
      />

      <StopFormModal
        visible={form !== null}
        stop={form?.stop ?? null}
        onClose={() => setForm(null)}
        onSaved={handleSaved}
      />

      {actionError ? <Text style={styles.errorBanner}>{actionError}</Text> : null}

      {stops.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>
            {all.length === 0 ? 'Todavía no hay paraderos registrados.' : 'Ningún paradero coincide con la búsqueda.'}
          </Text>
        </View>
      ) : null}

      {stops.map((stop) => {
        const busy = busyId === stop.id;
        return (
          <View key={stop.id} style={[styles.card, !stop.isActive && styles.cardDisabled]}>
            <View style={styles.rowTop}>
              <View style={styles.codeChip}>
                <Text style={styles.codeChipText}>{stop.code}</Text>
              </View>
              <View style={styles.rowTitle}>
                <Text style={styles.stopName}>{stop.name}</Text>
                <Text style={styles.muted}>
                  {stop.latitude.toFixed(5)}, {stop.longitude.toFixed(5)}
                </Text>
              </View>
            </View>

            <View style={styles.badges}>
              {stop.isActive ? (
                <Text style={[styles.badge, styles.badgeOk]}>Activo</Text>
              ) : (
                <Text style={[styles.badge, styles.badgeOff]}>Desactivado</Text>
              )}
              <Text style={styles.badgeInfo}>
                {stop.routesCount === 1 ? 'En 1 recorrido' : `En ${stop.routesCount} recorridos`}
              </Text>
            </View>

            <View style={styles.actions}>
              <Pressable
                style={[styles.secondaryButton, busy && styles.buttonBusy]}
                disabled={busy}
                onPress={() => setForm({ stop })}
              >
                <Text style={styles.secondaryButtonText}>Editar</Text>
              </Pressable>
              <Pressable
                style={[styles.secondaryButton, busy && styles.buttonBusy]}
                disabled={busy}
                onPress={() => toggleEnabled(stop)}
              >
                <Text style={styles.secondaryButtonText}>{stop.isActive ? 'Desactivar' : 'Activar'}</Text>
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
      minWidth: 48,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 10,
      alignItems: 'center',
      backgroundColor: '#37474F',
    },
    codeChipText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
    stopName: { fontSize: 15, fontWeight: '700', color: colors.text },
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
    buttonBusy: { opacity: 0.5 },
    primaryButton: {
      paddingVertical: 12,
      borderRadius: 10,
      backgroundColor: colors.accent,
      alignItems: 'center',
    },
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