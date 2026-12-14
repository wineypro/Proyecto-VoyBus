import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { cancelAdminShift } from '@/api/admin';
import type { AdminShift } from '@/api/admin';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

type Props = {
  shift: AdminShift | null; // null = cerrado
  onClose: () => void;
  onSaved: () => void;
};

// ADM-03: cancela un turno que aún no comenzó. El motivo es obligatorio.
export function CancelShiftModal({ shift, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!shift) return;
    setReason('');
    setError(null);
    setSaving(false);
  }, [shift]);

  const submit = async () => {
    if (!shift) return;
    if (!reason.trim()) {
      setError('Indica el motivo de la cancelación');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await cancelAdminShift(shift.id, reason.trim());
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cancelar el turno');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={shift !== null} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <Text style={styles.title}>Cancelar turno</Text>
          <Text style={styles.sub}>
            {shift?.driver ? `${shift.driver.name} · ${shift.vehicle?.code ?? ''}` : ''}
          </Text>
          <Text style={styles.help}>
            El turno dejará de aparecer en la vista del conductor y su horario quedará libre.
          </Text>

          <Text style={styles.label}>Motivo (obligatorio)</Text>
          <TextInput
            style={[styles.input, error && styles.inputError]}
            value={reason}
            onChangeText={(t) => {
              setReason(t);
              setError(null);
            }}
            placeholder="Ej. Conductor con licencia médica"
            placeholderTextColor={colors.text + '88'}
            multiline
            maxLength={500}
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}

          <View style={styles.footer}>
            <Pressable style={styles.cancelButton} onPress={onClose} disabled={saving}>
              <Text style={styles.cancelText}>Volver</Text>
            </Pressable>
            <Pressable style={[styles.saveButton, saving && styles.saveButtonBusy]} onPress={submit} disabled={saving}>
              <Text style={styles.saveText}>{saving ? 'Cancelando…' : 'Cancelar turno'}</Text>
            </Pressable>
          </View>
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
      width: '100%',
      maxWidth: 520,
      alignSelf: 'center',
      borderWidth: 1,
      borderColor: colors.secondary,
      padding: 20,
      gap: 6,
    },
    title: { fontSize: 20, fontWeight: '700', color: colors.primary },
    sub: { fontSize: 14, fontWeight: '600', color: colors.text },
    help: { fontSize: 12, color: colors.text, opacity: 0.75 },
    label: { marginTop: 10, fontWeight: '600', color: colors.text },
    input: {
      minHeight: 70,
      textAlignVertical: 'top',
      backgroundColor: colors.white,
      borderColor: colors.secondary,
      borderWidth: 1,
      borderRadius: 8,
      padding: 12,
      color: colors.text,
    },
    inputError: { borderColor: colors.error },
    error: { color: colors.error, fontSize: 12 },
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
    saveButton: { flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.error, alignItems: 'center' },
    saveButtonBusy: { opacity: 0.6 },
    saveText: { color: '#FFFFFF', fontWeight: '800' },
  });