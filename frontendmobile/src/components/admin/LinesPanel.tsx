import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { getAdminLines, setAdminLineStatus } from '@/api/admin';
import type { AdminLine } from '@/api/admin';
import { useAsync } from '@/hooks/useAsync';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { confirmAction } from './confirm';
import { LineFormModal } from './LineFormModal';

// ADM-01: lista de líneas con crear, editar, activar/desactivar y suspender/reanudar el servicio.
export function LinesPanel() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { data, error, loading, reload } = useAsync(getAdminLines);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  // Formulario: null = cerrado; { line: null } = crear; { line } = editar.
  const [form, setForm] = useState<{ line: AdminLine | null } | null>(null);

  const handleSaved = async () => {
    setForm(null);
    await reload();
  };

  const run = async (line: AdminLine, input: { status?: AdminLine['status']; isActive?: boolean }) => {
    setBusyId(line.id);
    setActionError(null);
    try {
      await setAdminLineStatus(line.id, input);
      await reload();
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'No se pudo completar la acción');
    } finally {
      setBusyId(null);
    }
  };

  const toggleEnabled = async (line: AdminLine) => {
    const enabling = !line.isActive;
    const ok = await confirmAction(
      enabling ? 'Activar línea' : 'Desactivar línea',
      enabling
        ? `${line.code} volverá a mostrarse a los pasajeros y podrá usarse en nuevas asignaciones.`
        : `${line.code} dejará de mostrarse a los pasajeros y no podrá usarse en nuevas asignaciones.`,
      enabling ? 'Activar' : 'Desactivar',
    );
    if (ok) await run(line, { isActive: enabling });
  };

  const toggleService = async (line: AdminLine) => {
    const suspending = line.status === 'active';
    const ok = await confirmAction(
      suspending ? 'Suspender servicio' : 'Reanudar servicio',
      suspending
        ? `${line.code} se mostrará como suspendida a los pasajeros.`
        : `${line.code} volverá a mostrarse como activa.`,
      suspending ? 'Suspender' : 'Reanudar',
    );
    if (ok) await run(line, { status: suspending ? 'suspended' : 'active' });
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

  const lines = data ?? [];

  return (
    <View style={styles.wrapper}>
      <Pressable style={styles.primaryButton} onPress={() => setForm({ line: null })}>
        <Text style={styles.primaryButtonText}>+ Nueva línea</Text>
      </Pressable>

      <LineFormModal
        visible={form !== null}
        line={form?.line ?? null}
        onClose={() => setForm(null)}
        onSaved={handleSaved}
      />

      {actionError ? <Text style={styles.errorBanner}>{actionError}</Text> : null}

      {lines.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.muted}>Todavía no hay líneas registradas.</Text>
        </View>
      ) : null}

      {lines.map((line) => {
        const busy = busyId === line.id;
        return (
          <View key={line.id} style={[styles.card, !line.isActive && styles.cardDisabled]}>
            <View style={styles.rowTop}>
              <View style={[styles.codeChip, { backgroundColor: line.color }]}>
                <Text style={styles.codeChipText}>{line.code}</Text>
              </View>
              <View style={styles.rowTitle}>
                <Text style={styles.lineName}>{line.name}</Text>
                <Text style={styles.muted}>
                  {line.origin && line.destination
                    ? `${line.origin} → ${line.destination}`
                    : 'Sin origen y destino definidos'}
                </Text>
              </View>
            </View>

            <View style={styles.badges}>
              {!line.isActive ? (
                <Text style={[styles.badge, styles.badgeOff]}>Desactivada</Text>
              ) : line.status === 'suspended' ? (
                <Text style={[styles.badge, styles.badgeWarn]}>Servicio suspendido</Text>
              ) : (
                <Text style={[styles.badge, styles.badgeOk]}>Activa</Text>
              )}
              <Text style={styles.badgeInfo}>
                {line.routesCount === 1 ? '1 recorrido' : `${line.routesCount} recorridos`}
              </Text>
            </View>

            <View style={styles.actions}>
              <Pressable
                style={[styles.secondaryButton, busy && styles.buttonBusy]}
                disabled={busy}
                onPress={() => setForm({ line })}
              >
                <Text style={styles.secondaryButtonText}>Editar</Text>
              </Pressable>
              <Pressable
                style={[styles.secondaryButton, busy && styles.buttonBusy]}
                disabled={busy}
                onPress={() => toggleEnabled(line)}
              >
                <Text style={styles.secondaryButtonText}>
                  {line.isActive ? 'Desactivar' : 'Activar'}
                </Text>
              </Pressable>
              {line.isActive ? (
                <Pressable
                  style={[styles.secondaryButton, busy && styles.buttonBusy]}
                  disabled={busy}
                  onPress={() => toggleService(line)}
                >
                  <Text style={styles.secondaryButtonText}>
                    {line.status === 'active' ? 'Suspender servicio' : 'Reanudar servicio'}
                  </Text>
                </Pressable>
              ) : null}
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
    },
    codeChipText: { color: '#FFFFFF', fontWeight: '800', fontSize: 15 },
    lineName: { fontSize: 15, fontWeight: '700', color: colors.text },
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
    badgeWarn: { backgroundColor: colors.accent, color: colors.onAccent },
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