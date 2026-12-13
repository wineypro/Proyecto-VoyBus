import { useEffect, useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { OPERATIONAL_STATUSES, setAdminVehicleStatus } from '@/api/admin';
import type { AdminVehicle, OperationalStatus } from '@/api/admin';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { STATUS_HELP, STATUS_LABEL } from './vehicleStatus';

type Props = {
  vehicle: AdminVehicle | null; // null = cerrado
  onClose: () => void;
  onSaved: () => void;
};

// ADM-02: cambia el estado operativo de un vehículo. El motivo es obligatorio salvo al volver a "operativo".
export function VehicleStatusModal({ vehicle, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [status, setStatus] = useState<OperationalStatus>('operativo');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!vehicle) return;
    setStatus(vehicle.operationalStatus);
    setReason('');
    setError(null);
    setSaving(false);
  }, [vehicle]);

  const needsReason = status !== 'operativo';

  const submit = async () => {
    if (!vehicle) return;
    if (status === vehicle.operationalStatus) {
      setError('Elige un estado distinto al actual');
      return;
    }
    if (needsReason && !reason.trim()) {
      setError('Indica el motivo del cambio de estado');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await setAdminVehicleStatus(vehicle.id, status, reason.trim() || undefined);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cambiar el estado');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={vehicle !== null} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.title}>Estado de {vehicle?.code}</Text>
            <Text style={styles.sub}>
              Actual: {vehicle ? STATUS_LABEL[vehicle.operationalStatus] : ''}
            </Text>

            {OPERATIONAL_STATUSES.map((s) => (
              <Pressable
                key={s}
                onPress={() => {
                  setStatus(s);
                  setError(null);
                }}
                style={[styles.option, status === s && styles.optionActive]}
              >
                <Text style={[styles.optionTitle, status === s && styles.optionTitleActive]}>{STATUS_LABEL[s]}</Text>
                <Text style={[styles.optionHelp, status === s && styles.optionTitleActive]}>{STATUS_HELP[s]}</Text>
              </Pressable>
            ))}

            <Text style={styles.label}>{needsReason ? 'Motivo (obligatorio)' : 'Motivo (opcional)'}</Text>
            <TextInput
              style={[styles.input, styles.multiline]}
              value={reason}
              onChangeText={(text) => {
                setReason(text);
                setError(null);
              }}
              placeholder="Ej. Cambio de frenos"
              placeholderTextColor={colors.text + '88'}
              multiline
              maxLength={500}
            />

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
      overflow: 'hidden',
    },
    content: { padding: 20, paddingBottom: 24 },
    title: { fontSize: 20, fontWeight: '700', color: colors.primary },
    sub: { fontSize: 13, color: colors.text, opacity: 0.75, marginBottom: 10, marginTop: 2 },
    option: {
      padding: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      marginBottom: 8,
      gap: 2,
    },
    optionActive: { backgroundColor: colors.primary },
    optionTitle: { color: colors.primary, fontWeight: '800', fontSize: 14 },
    optionHelp: { color: colors.text, fontSize: 12 },
    optionTitleActive: { color: colors.onPrimary },
    label: { marginBottom: 6, marginTop: 10, fontWeight: '600', color: colors.text },
    input: {
      backgroundColor: colors.white,
      borderColor: colors.secondary,
      borderWidth: 1,
      borderRadius: 8,
      padding: 12,
      color: colors.text,
    },
    multiline: { minHeight: 70, textAlignVertical: 'top' },
    generalError: {
      color: colors.error,
      fontSize: 13,
      marginTop: 14,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: 8,
      padding: 10,
    },
    footer: { flexDirection: 'row', gap: 10, marginTop: 22 },
    cancelButton: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      alignItems: 'center',
    },
    cancelText: { color: colors.primary, fontWeight: '700' },
    saveButton: { flex: 1, paddingVertical: 12, borderRadius: 10, backgroundColor: colors.accent, alignItems: 'center' },
    saveButtonBusy: { opacity: 0.6 },
    saveText: { color: colors.onAccent, fontWeight: '800' },
  });