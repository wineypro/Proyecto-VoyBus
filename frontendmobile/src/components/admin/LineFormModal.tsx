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

import { createAdminLine, updateAdminLine } from '@/api/admin';
import type { AdminLine, ServiceStatus } from '@/api/admin';
import { ApiError } from '@/api/client';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

// Colores sugeridos: ninguno es de la paleta de la app, y se distinguen entre sí.
const SUGGESTED_COLORS = [
  '#D32F2F',
  '#1976D2',
  '#7B1FA2',
  '#C2185B',
  '#5D4037',
  '#3949AB',
  '#00838F',
];

type Field = 'code' | 'name' | 'origin' | 'destination' | 'color';
type FieldErrors = Partial<Record<Field, string>>;

type Props = {
  visible: boolean;
  line: AdminLine | null; // null = crear una línea nueva
  onClose: () => void;
  onSaved: () => void;
};

const normalizeColor = (value: string) => {
  const v = value.trim();
  return v.startsWith('#') ? v : `#${v}`;
};

// Mismas reglas que valida el backend, para avisar antes de enviar.
function validate(values: Record<Field, string>): FieldErrors {
  const errors: FieldErrors = {};
  const code = values.code.trim();
  if (!code) errors.code = 'El código es obligatorio';
  else if (code.length > 10) errors.code = 'El código admite hasta 10 caracteres';
  else if (!/^[A-Za-z0-9-]+$/.test(code)) errors.code = 'Solo letras, números y guion, sin espacios';

  const name = values.name.trim();
  if (!name) errors.name = 'El nombre es obligatorio';
  else if (name.length > 100) errors.name = 'El nombre admite hasta 100 caracteres';

  if (values.origin.trim().length > 100) errors.origin = 'Admite hasta 100 caracteres';
  if (values.destination.trim().length > 100) errors.destination = 'Admite hasta 100 caracteres';

  if (!/^#[0-9a-fA-F]{6}$/.test(normalizeColor(values.color))) {
    errors.color = 'Usa el formato #RRGGBB, por ejemplo #D32F2F';
  }
  return errors;
}

// Convierte los errores que devuelve el backend en mensajes bajo cada campo.
function backendErrors(err: unknown): { fields: FieldErrors; general: string | null } {
  if (!(err instanceof ApiError)) {
    return { fields: {}, general: 'No se pudo guardar la línea' };
  }
  const known: Field[] = ['code', 'name', 'origin', 'destination', 'color'];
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

// ADM-01: formulario para crear o editar una línea.
export function LineFormModal({ visible, line, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const editing = line !== null;

  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [color, setColor] = useState(SUGGESTED_COLORS[0]);
  const [status, setStatus] = useState<ServiceStatus>('active');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Cada vez que se abre el formulario, parte con los datos de la línea (o vacío).
  useEffect(() => {
    if (!visible) return;
    setCode(line?.code ?? '');
    setName(line?.name ?? '');
    setOrigin(line?.origin ?? '');
    setDestination(line?.destination ?? '');
    setColor(line?.color ?? SUGGESTED_COLORS[0]);
    setStatus('active');
    setErrors({});
    setGeneral(null);
    setSaving(false);
  }, [visible, line]);

  const normalizedColor = normalizeColor(color).toUpperCase();
  const colorIsValid = /^#[0-9A-F]{6}$/.test(normalizedColor);

  const submit = async () => {
    const found = validate({ code, name, origin, destination, color });
    setErrors(found);
    setGeneral(null);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const payload = {
        code: code.trim(),
        name: name.trim(),
        origin: origin.trim(),
        destination: destination.trim(),
        color: normalizedColor,
      };
      if (line) await updateAdminLine(line.id, payload);
      else await createAdminLine({ ...payload, status });
      onSaved();
    } catch (e) {
      const parsed = backendErrors(e);
      setErrors(parsed.fields);
      setGeneral(parsed.general);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.title}>{editing ? `Editar ${line?.code}` : 'Nueva línea'}</Text>

            <Text style={styles.label}>Código</Text>
            <TextInput
              style={[styles.input, errors.code && styles.inputError]}
              value={code}
              onChangeText={setCode}
              placeholder="Ej. L4"
              placeholderTextColor={colors.text + '88'}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={10}
            />
            {errors.code ? <Text style={styles.error}>{errors.code}</Text> : null}

            <Text style={styles.label}>Nombre</Text>
            <TextInput
              style={[styles.input, errors.name && styles.inputError]}
              value={name}
              onChangeText={setName}
              placeholder="Ej. Línea 4 · Norte - Sur"
              placeholderTextColor={colors.text + '88'}
            />
            {errors.name ? <Text style={styles.error}>{errors.name}</Text> : null}

            <Text style={styles.label}>Origen</Text>
            <TextInput
              style={[styles.input, errors.origin && styles.inputError]}
              value={origin}
              onChangeText={setOrigin}
              placeholder="Opcional"
              placeholderTextColor={colors.text + '88'}
            />
            {errors.origin ? <Text style={styles.error}>{errors.origin}</Text> : null}

            <Text style={styles.label}>Destino</Text>
            <TextInput
              style={[styles.input, errors.destination && styles.inputError]}
              value={destination}
              onChangeText={setDestination}
              placeholder="Opcional"
              placeholderTextColor={colors.text + '88'}
            />
            {errors.destination ? <Text style={styles.error}>{errors.destination}</Text> : null}

            <Text style={styles.label}>Color de la línea</Text>
            <View style={styles.swatches}>
              {SUGGESTED_COLORS.map((c) => {
                const selected = colorIsValid && normalizedColor === c;
                return (
                  <Pressable
                    key={c}
                    onPress={() => setColor(c)}
                    accessibilityLabel={`Color ${c}`}
                    style={[styles.swatch, { backgroundColor: c }, selected && styles.swatchSelected]}
                  >
                    {selected ? <Text style={styles.swatchCheck}>✓</Text> : null}
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.colorRow}>
              <View
                style={[styles.colorPreview, { backgroundColor: colorIsValid ? normalizedColor : colors.secondary }]}
              />
              <TextInput
                style={[styles.input, styles.colorInput, errors.color && styles.inputError]}
                value={color}
                onChangeText={setColor}
                placeholder="#RRGGBB"
                placeholderTextColor={colors.text + '88'}
                autoCapitalize="characters"
                autoCorrect={false}
                maxLength={7}
              />
            </View>
            {errors.color ? <Text style={styles.error}>{errors.color}</Text> : null}

            {!editing ? (
              <>
                <Text style={styles.label}>Estado inicial del servicio</Text>
                <View style={styles.statusRow}>
                  {(
                    [
                      { key: 'active', label: 'Activa' },
                      { key: 'suspended', label: 'Suspendida' },
                    ] as { key: ServiceStatus; label: string }[]
                  ).map((s) => (
                    <Pressable
                      key={s.key}
                      style={[styles.statusOption, status === s.key && styles.statusOptionActive]}
                      onPress={() => setStatus(s.key)}
                    >
                      <Text style={[styles.statusText, status === s.key && styles.statusTextActive]}>
                        {s.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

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
    swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    swatch: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: 'transparent',
    },
    swatchSelected: { borderColor: colors.text },
    swatchCheck: { color: '#FFFFFF', fontWeight: '800', fontSize: 16 },
    colorRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },
    colorPreview: { width: 38, height: 38, borderRadius: 8, borderWidth: 1, borderColor: colors.secondary },
    colorInput: { flex: 1 },
    statusRow: { flexDirection: 'row', gap: 8 },
    statusOption: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      alignItems: 'center',
    },
    statusOptionActive: { backgroundColor: colors.primary },
    statusText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
    statusTextActive: { color: colors.onPrimary },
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