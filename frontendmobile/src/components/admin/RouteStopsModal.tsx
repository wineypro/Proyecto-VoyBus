import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { replaceAdminRouteStops } from '@/api/admin';
import type { AdminRoute, AdminStop } from '@/api/admin';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { StopSequenceEditor } from './StopSequenceEditor';

type Props = {
  route: AdminRoute | null; // null = cerrado
  allStops: AdminStop[];
  onClose: () => void;
  onSaved: () => void;
};

// ADM-01: cambia los paraderos y su orden en un recorrido que ya existe.
export function RouteStopsModal({ route, allStops, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [stopIds, setStopIds] = useState<number[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!route) return;
    setStopIds([...route.stops].sort((a, b) => a.sequence - b.sequence).map((s) => s.id));
    setError(null);
    setSaving(false);
  }, [route]);

  const submit = async () => {
    if (!route) return;
    if (stopIds.length < 2) {
      setError('Un recorrido necesita al menos 2 paraderos (inicio y término)');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await replaceAdminRouteStops(route.id, stopIds);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron guardar los paraderos');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={route !== null} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.title}>Paraderos del recorrido</Text>
            <Text style={styles.subtitle}>
              {route ? `${route.lineCode} · ${route.direction}` : ''}
            </Text>
            <Text style={styles.hint}>
              El primer paradero es el inicio y el último es el término. Usa las flechas para ordenar.
            </Text>

            <StopSequenceEditor stopIds={stopIds} onChange={setStopIds} allStops={allStops} />

            {error ? <Text style={styles.generalError}>{error}</Text> : null}

            <View style={styles.footer}>
              <Pressable style={styles.cancelButton} onPress={onClose} disabled={saving}>
                <Text style={styles.cancelText}>Cancelar</Text>
              </Pressable>
              <Pressable
                style={[styles.saveButton, saving && styles.saveButtonBusy]}
                onPress={submit}
                disabled={saving}
              >
                <Text style={styles.saveText}>{saving ? 'Guardando…' : 'Guardar'}</Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 16 },
    sheet: {
      backgroundColor: colors.background,
      borderRadius: 16,
      maxHeight: '92%',
      width: '100%',
      maxWidth: 520,
      alignSelf: 'center',
      borderWidth: 1,
      borderColor: colors.secondary,
    },
    content: { padding: 20, paddingBottom: 24, gap: 8 },
    title: { fontSize: 20, fontWeight: '700', color: colors.primary },
    subtitle: { fontSize: 14, fontWeight: '600', color: colors.text },
    hint: { fontSize: 12, color: colors.text, opacity: 0.75, marginBottom: 6 },
    generalError: {
      color: colors.error,
      fontSize: 13,
      marginTop: 8,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: 8,
      padding: 10,
    },
    footer: { flexDirection: 'row', gap: 10, marginTop: 14 },
    cancelButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      alignItems: 'center',
    },
    cancelText: { color: colors.primary, fontWeight: '700' },
    saveButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 10,
      backgroundColor: colors.accent,
      alignItems: 'center',
    },
    saveButtonBusy: { opacity: 0.6 },
    saveText: { color: colors.onAccent, fontWeight: '800' },
  });
