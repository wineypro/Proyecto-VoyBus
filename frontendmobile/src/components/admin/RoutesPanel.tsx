import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { getAdminLines, getAdminRoutes, getAdminStops } from '@/api/admin';
import type { AdminRoute } from '@/api/admin';
import { useAsync } from '@/hooks/useAsync';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { RouteFormModal } from './RouteFormModal';
import { RouteStopsModal } from './RouteStopsModal';

// Carga recorridos, líneas y paraderos juntos: el formulario necesita los tres.
const loadAll = async () => {
  const [routes, lines, stops] = await Promise.all([getAdminRoutes(), getAdminLines(), getAdminStops()]);
  return { routes, lines, stops };
};

// ADM-01: lista de recorridos con filtro por línea, crear, editar y cambiar paraderos.
export function RoutesPanel() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { data, error, loading, reload } = useAsync(loadAll);
  const [lineFilter, setLineFilter] = useState<number | null>(null);
  // Formulario: null = cerrado; { route: null } = crear; { route } = editar.
  const [form, setForm] = useState<{ route: AdminRoute | null } | null>(null);
  const [stopsRoute, setStopsRoute] = useState<AdminRoute | null>(null);

  const handleSaved = async () => {
    setForm(null);
    setStopsRoute(null);
    await reload();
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

  const lines = data?.lines ?? [];
  const stops = data?.stops ?? [];
  const routes = (data?.routes ?? []).filter((r) => lineFilter === null || r.lineId === lineFilter);
  const lineById = new Map(lines.map((l) => [l.id, l]));

  return (
    <View style={styles.wrapper}>
      <Pressable style={styles.primaryButton} onPress={() => setForm({ route: null })}>
        <Text style={styles.primaryButtonText}>+ Nuevo recorrido</Text>
      </Pressable>

      <View style={styles.filters}>
        <Pressable
          style={[styles.filterChip, lineFilter === null && styles.filterChipActive]}
          onPress={() => setLineFilter(null)}
        >
          <Text style={[styles.filterText, lineFilter === null && styles.filterTextActive]}>Todas</Text>
        </Pressable>
        {lines.map((l) => (
          <Pressable
            key={l.id}
            style={[
              styles.filterChip,
              { borderColor: l.color },
              lineFilter === l.id && { backgroundColor: l.color },
            ]}
            onPress={() => setLineFilter(l.id)}
          >
            <Text style={[styles.filterText, lineFilter === l.id && styles.filterTextActive]}>
              {l.code}
            </Text>
          </Pressable>
        ))}
      </View>

      <RouteFormModal
        visible={form !== null}
        route={form?.route ?? null}
        lines={lines}
        allStops={stops}
        defaultLineId={lineFilter}
        onClose={() => setForm(null)}
        onSaved={handleSaved}
      />
      <RouteStopsModal
        route={stopsRoute}
        allStops={stops}
        onClose={() => setStopsRoute(null)}
        onSaved={handleSaved}
      />

      {routes.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>No hay recorridos para mostrar.</Text>
        </View>
      ) : null}

      {routes.map((route) => {
        const line = lineById.get(route.lineId);
        return (
          <View key={route.id} style={[styles.card, line && !line.isActive && styles.cardDisabled]}>
            <View style={styles.rowTop}>
              <View style={[styles.codeChip, { backgroundColor: route.lineColor ?? colors.primary }]}>
                <Text style={styles.codeChipText}>{route.lineCode}</Text>
              </View>
              <View style={styles.rowTitle}>
                <Text style={styles.routeName}>{route.direction}</Text>
                <Text style={styles.muted}>{`${route.origin} → ${route.destination}`}</Text>
              </View>
            </View>

            <Text style={styles.muted}>{`${route.operatingDays} · ${route.schedule}`}</Text>
            <Text style={styles.stopsLine}>
              {`${route.stops.length} paraderos: ${route.stops.map((s) => s.code).join(' → ')}`}
            </Text>
            {line && !line.isActive ? <Text style={styles.badgeOff}>Línea desactivada</Text> : null}

            <View style={styles.actions}>
              <Pressable style={styles.secondaryButton} onPress={() => setForm({ route })}>
                <Text style={styles.secondaryButtonText}>Editar</Text>
              </Pressable>
              <Pressable style={styles.secondaryButton} onPress={() => setStopsRoute(route)}>
                <Text style={styles.secondaryButtonText}>Paraderos</Text>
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
      gap: 8,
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
    },
    codeChipText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
    routeName: { fontSize: 15, fontWeight: '700', color: colors.text },
    muted: { fontSize: 13, color: colors.text, opacity: 0.75 },
    stopsLine: { fontSize: 12, color: colors.text, opacity: 0.75 },
    badgeOff: {
      alignSelf: 'flex-start',
      fontSize: 12,
      fontWeight: '700',
      paddingVertical: 4,
      paddingHorizontal: 10,
      borderRadius: 999,
      overflow: 'hidden',
      backgroundColor: colors.secondary,
      color: colors.text,
    },
    filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    filterChip: {
      paddingVertical: 7,
      paddingHorizontal: 14,
      borderRadius: 999,
      borderWidth: 2,
      borderColor: colors.primary,
    },
    filterChipActive: { backgroundColor: colors.primary },
    filterText: { fontWeight: '800', fontSize: 13, color: colors.text },
    filterTextActive: { color: '#FFFFFF' },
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
    primaryButton: {
      paddingVertical: 12,
      borderRadius: 10,
      backgroundColor: colors.accent,
      alignItems: 'center',
    },
    primaryButtonText: { color: colors.onAccent, fontWeight: '800', fontSize: 14 },
    errorText: { color: colors.error, fontSize: 14 },
  });