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

import { createAdminDriver, updateAdminDriver } from '@/api/admin';
import type { AdminDriver } from '@/api/admin';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { mapApiError } from './formErrors';

const FIELDS = ['name', 'email', 'phone', 'driverCode', 'password'] as const;
type Field = (typeof FIELDS)[number];
type FieldErrors = Partial<Record<Field, string>>;

type Props = {
  visible: boolean;
  driver: AdminDriver | null; // null = crear
  onClose: () => void;
  onSaved: () => void;
};

type Values = Record<Field, string>;

// Mismas reglas que valida el backend, para avisar antes de enviar.
function validate(v: Values, creating: boolean): FieldErrors {
  const e: FieldErrors = {};
  const name = v.name.trim();
  if (name.length < 2) e.name = 'El nombre es obligatorio';
  else if (name.length > 80) e.name = 'El nombre admite hasta 80 caracteres';

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = 'El correo no es válido';

  const phone = v.phone.trim();
  if (phone && !/^[0-9]{8,15}$/.test(phone.replace(/[\s-]/g, '').replace(/^\+/, ''))) {
    e.phone = 'El teléfono no es válido';
  }

  const code = v.driverCode.trim();
  if (!code) e.driverCode = 'El código del conductor es obligatorio';
  else if (code.length > 30) e.driverCode = 'El código admite hasta 30 caracteres';
  else if (!/^[A-Za-z0-9-]+$/.test(code)) e.driverCode = 'Solo letras, números y guion, sin espacios';

  if (creating) {
    const p = v.password;
    if (p.length < 8 || p.length > 15) e.password = 'La contraseña debe tener entre 8 y 15 caracteres';
    else if (!/[a-z]/.test(p)) e.password = 'La contraseña debe incluir una minúscula';
    else if (!/[A-Z]/.test(p)) e.password = 'La contraseña debe incluir una mayúscula';
    else if (!/[0-9]/.test(p)) e.password = 'La contraseña debe incluir un número';
    else if (!/[^A-Za-z0-9]/.test(p)) e.password = 'La contraseña debe incluir un símbolo';
  }
  return e;
}

// ADM-02: formulario para crear o editar un conductor.
export function DriverFormModal({ visible, driver, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const creating = driver === null;

  const [values, setValues] = useState<Values>({ name: '', email: '', phone: '', driverCode: '', password: '' });
  const [errors, setErrors] = useState<FieldErrors>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setValues({
      name: driver?.name ?? '',
      email: driver?.email ?? '',
      phone: driver?.phone ?? '',
      driverCode: driver?.driverCode ?? '',
      password: '',
    });
    setErrors({});
    setGeneral(null);
    setSaving(false);
  }, [visible, driver]);

  const set = (field: Field) => (text: string) => setValues((prev) => ({ ...prev, [field]: text }));

  const submit = async () => {
    const found = validate(values, creating);
    setErrors(found);
    setGeneral(null);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const base = {
        name: values.name.trim(),
        email: values.email.trim(),
        driverCode: values.driverCode.trim(),
      };
      const phone = values.phone.trim();
      if (driver) {
        await updateAdminDriver(driver.id, { ...base, phone }); // '' quita el teléfono
      } else {
        await createAdminDriver({ ...base, ...(phone ? { phone } : {}), password: values.password });
      }
      onSaved();
    } catch (e) {
      const parsed = mapApiError(e, FIELDS, 'No se pudo guardar el conductor');
      setErrors(parsed.fields);
      setGeneral(parsed.general);
    } finally {
      setSaving(false);
    }
  };

  const ph = colors.text + '88';
  const field = (
    key: Field,
    label: string,
    props: Record<string, unknown> = {},
  ) => (
    <>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, errors[key] && styles.inputError]}
        value={values[key]}
        onChangeText={set(key)}
        placeholderTextColor={ph}
        autoCorrect={false}
        {...props}
      />
      {errors[key] ? <Text style={styles.error}>{errors[key]}</Text> : null}
    </>
  );

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.title}>{creating ? 'Nuevo conductor' : `Editar ${driver?.driverCode}`}</Text>

            {field('name', 'Nombre', { placeholder: 'Ej. Ana Pérez', maxLength: 80 })}
            {field('email', 'Correo', {
              placeholder: 'conductor@voybus.cl',
              autoCapitalize: 'none',
              keyboardType: 'email-address',
            })}
            {field('phone', 'Teléfono (opcional)', {
              placeholder: '+56 9 1234 5678',
              keyboardType: 'phone-pad',
            })}
            {field('driverCode', 'Código de conductor', {
              placeholder: 'Ej. COND-03',
              autoCapitalize: 'characters',
              maxLength: 30,
            })}

            {creating ? (
              <>
                {field('password', 'Contraseña inicial', {
                  placeholder: 'Ej. Nuevo123!',
                  autoCapitalize: 'none',
                  maxLength: 15,
                })}
                <Text style={styles.hint}>
                  De 8 a 15 caracteres, con mayúscula, minúscula, número y símbolo. Entrégasela al conductor por
                  un medio seguro.
                </Text>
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
    hint: { fontSize: 12, color: colors.text, opacity: 0.75, marginTop: 6 },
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