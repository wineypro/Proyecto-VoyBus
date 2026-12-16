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

import { createAdminStop, updateAdminStop } from '@/api/admin';
import type { AdminStop } from '@/api/admin';
import { ApiError } from '@/api/client';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

type Field = 'code' | 'name' | 'latitude' | 'longitude';
type FieldErrors = Partial<Record<Field, string>>;

type Props = {
  visible: boolean;
  stop: AdminStop | null; // null = crear un paradero nuevo
  onClose: () => void;
  onSaved: () => void;
};

// Acepta coma o punto decimal (ej. "-23,65" o "-23.65"). Devuelve null si no es un número.
const parseCoord = (value: string): number | null => {
  const v = value.trim().replace(',', '.');
  if (v === '' || !/^-?\d+(\.\d+)?$/.test(v)) return null;
  return Number(v);
};

// Mismas reglas que valida el backend, para avisar antes de enviar.
function validate(values: Record<Field, string>): FieldErrors {
  const errors: FieldErrors = {};
  const code = values.code.trim();
  if (!code) errors.code = 'El código es obligatorio';
  else if (code.length > 15) errors.code = 'El código admite hasta 15 caracteres';
  else if (!/^[A-Za-z0-9-]+$/.test(code)) errors.code = 'Solo letras, números y guion, sin espacios';

  const name = values.name.trim();
  if (!name) errors.name = 'El nombre es obligatorio';
  else if (name.length > 120) errors.name = 'El nombre admite hasta 120 caracteres';

  const lat = parseCoord(values.latitude);
  if (lat === null) errors.latitude = 'Ingresa un número, por ejemplo -23.6509';
  else if (lat < -90 || lat > 90) errors.latitude = 'La latitud debe estar entre -90 y 90';

  const lng = parseCoord(values.longitude);
  if (lng === null) errors.longitude = 'Ingresa un número, por ejemplo -70.3975';
  else if (lng < -180 || lng > 180) errors.longitude = 'La longitud debe estar entre -180 y 180';

  return errors;
}

// Convierte los errores que devuelve el backend en mensajes bajo cada campo.
function backendErrors(err: unknown): { fields: FieldErrors; general: string | null } {
  if (!(err instanceof ApiError)) {
    return { fields: {}, general: 'No se pudo guardar el paradero' };
  }
  const known: Field[] = ['code', 'name', 'latitude', 'longitude'];
  const fields: FieldErrors = {};
  const details = err.details as unknown;
  if (err.code === 'DUPLICATE_CODE') {
    fields.code = err.message;
  } else if (Array.isArray(details)) {
    for (const issue of details as { path?: unknown[]; message?: string }[]) {
      const key = issue.path?.[0];
      if (typeof key === 'string' && known.includes(key as Field) && !fields[key as Field]) {
        fields[key as Field] = issue.message ?? 'Valor inválido';
      }
    }
  }
  return { fields, general: Object.keys(fields).length > 0 ? null : err.message };
}

// ADM-01: formulario para crear o editar un paradero.
export function StopFormModal({ visible, stop, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const editing = stop !== null;

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setCode(stop?.code ?? '');
    setName(stop?.name ?? '');
    setLatitude(stop ? String(stop.latitude) : '');
    setLongitude(stop ? String(stop.longitude) : '');
    setErrors({});
    setGeneral(null);
    setSaving(false);
  }, [visible, stop]);

  const submit = async () => {
    const found = validate({ code, name, latitude, longitude });
    setErrors(found);
    setGeneral(null);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        latitude: parseCoord(latitude) as number,
        longitude: parseCoord(longitude) as number,
      };
      if (stop) await updateAdminStop(stop.id, payload);
      else await createAdminStop(payload);
      onSaved();
    } catch (e) {
      const parsed = backendErrors(e);
      setErrors(parsed.fields);
      setGeneral(parsed.general);
    } finally {
      setSaving(false);
    }
  };

  const placeholderColor = colors.text + '88';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.title}>{editing ? `Editar ${stop?.code}` : 'Nuevo paradero'}</Text>

            <Text style={styles.label}>Código</Text>
            <TextInput
              style={[styles.input, errors.code && styles.inputError]}
              value={code}
              onChangeText={setCode}
              placeholder="Ej. P12"
              placeholderTextColor={placeholderColor}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={15}
            />
            {errors.code ? <Text style={styles.error}>{errors.code}</Text> : null}

            <Text style={styles.label}>Nombre</Text>
            <TextInput
              style={[styles.input, errors.name && styles.inputError]}
              value={name}
              onChangeText={setName}
              placeholder="Ej. Plaza Colón"
              placeholderTextColor={placeholderColor}
            />
            {errors.name ? <Text style={styles.error}>{errors.name}</Text> : null}

            <Text style={styles.label}>Latitud</Text>
            <TextInput
              style={[styles.input, errors.latitude && styles.inputError]}
              value={latitude}
              onChangeText={setLatitude}
              placeholder="-23.6509"
              placeholderTextColor={placeholderColor}
              keyboardType="numbers-and-punctuation"
              autoCorrect={false}
            />
            {errors.latitude ? <Text style={styles.error}>{errors.latitude}</Text> : null}

            <Text style={styles.label}>Longitud</Text>
            <TextInput
              style={[styles.input, errors.longitude && styles.inputError]}
              value={longitude}
              onChangeText={setLongitude}
              placeholder="-70.3975"
              placeholderTextColor={placeholderColor}
              keyboardType="numbers-and-punctuation"
              autoCorrect={false}
            />
            {errors.longitude ? <Text style={styles.error}>{errors.longitude}</Text> : null}

            {general ? <Text style={styles.generalError}>{general}</Text> : null}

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
    overlay: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.5)',
      justifyContent: 'center',
      padding: 16,
    },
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
    content: { padding: 20, paddingBottom: 24 },
    title: { fontSize: 20, fontWeight: '700', color: colors.primary, marginBottom: 4 },
    label: { marginBottom: 6, marginTop: 14, fontWeight: '600', color: colors.text },
    input: {
      backgroundColor: colors.white,
      borderColor: colors.secondary,
      borderWidth: 1,
      borderRadius: 8,
      padding: 12,
      color: colors.text,
    },
    inputError: { borderColor: colors.error },
    error: { color: colors.error, fontSize: 12, marginTop: 4 },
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