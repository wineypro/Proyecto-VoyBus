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

import { createAdminVehicle, updateAdminVehicle } from '@/api/admin';
import type { AdminLine, AdminRoute, AdminVehicle } from '@/api/admin';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { mapApiError } from './formErrors';

const FIELDS = ['code', 'plate', 'capacity', 'lineId', 'lineRouteId'] as const;
type Field = (typeof FIELDS)[number];
type FieldErrors = Partial<Record<Field, string>>;

type Props = {
  visible: boolean;
  vehicle: AdminVehicle | null; // null = crear
  lines: AdminLine[];
  routes: AdminRoute[];
  onClose: () => void;
  onSaved: () => void;
};

// ADM-02: formulario para crear o editar un vehículo.
export function VehicleFormModal({ visible, vehicle, lines, routes, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const creating = vehicle === null;

  const [code, setCode] = useState('');
  const [plate, setPlate] = useState('');
  const [capacity, setCapacity] = useState('40');
  const [lineId, setLineId] = useState<number | null>(null);
  const [lineRouteId, setLineRouteId] = useState<number | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setCode(vehicle?.code ?? '');
    setPlate(vehicle?.plate ?? '');
    setCapacity(vehicle ? String(vehicle.capacity) : '40');
    setLineId(vehicle?.lineId ?? null);
    setLineRouteId(vehicle?.lineRouteId ?? null);
    setErrors({});
    setGeneral(null);
    setSaving(false);
  }, [visible, vehicle]);

  // Al elegir otra línea, el recorrido anterior ya no corresponde.
  const pickLine = (id: number) => {
    if (id !== lineId) setLineRouteId(null);
    setLineId(id);
  };

  const activeLines = lines.filter((l) => l.isActive || l.id === vehicle?.lineId);
  const lineRoutes = routes.filter((r) => r.lineId === lineId);

  const submit = async () => {
    const e: FieldErrors = {};
    const c = code.trim();
    if (!c) e.code = 'El código es obligatorio';
    else if (c.length > 20) e.code = 'El código admite hasta 20 caracteres';
    else if (!/^[A-Za-z0-9-]+$/.test(c)) e.code = 'Solo letras, números y guion, sin espacios';

    const p = plate.trim();
    if (!p) e.plate = 'La patente es obligatoria';
    else if (p.length > 15) e.plate = 'La patente admite hasta 15 caracteres';
    else if (!/^[A-Za-z0-9-]+$/.test(p)) e.plate = 'Solo letras, números y guion, sin espacios';

    const cap = Number(capacity.trim());
    if (!/^\d+$/.test(capacity.trim())) e.capacity = 'Ingresa un número entero';
    else if (cap < 1 || cap > 200) e.capacity = 'La capacidad debe estar entre 1 y 200';

    if (lineId === null) e.lineId = 'Elige una línea';
    else if (lineRouteId === null) e.lineRouteId = 'Elige un recorrido';

    setErrors(e);
    setGeneral(null);
    if (Object.keys(e).length > 0) return;

    setSaving(true);
    try {
      const base = { code: c, plate: p, capacity: cap, lineId: lineId as number, lineRouteId: lineRouteId as number };
      if (vehicle) await updateAdminVehicle(vehicle.id, base);
      else await createAdminVehicle(base);
      onSaved();
    } catch (err) {
      const parsed = mapApiError(err, FIELDS, 'No se pudo guardar el vehículo');
      setErrors(parsed.fields);
      setGeneral(parsed.general);
    } finally {
      setSaving(false);
    }
  };

  const ph = colors.text + '88';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.title}>{creating ? 'Nuevo vehículo' : `Editar ${vehicle?.code}`}</Text>

            <Text style={styles.label}>Código</Text>
            <TextInput
              style={[styles.input, errors.code && styles.inputError]}
              value={code}
              onChangeText={setCode}
              placeholder="Ej. BUS-20"
              placeholderTextColor={ph}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={20}
            />
            {errors.code ? <Text style={styles.error}>{errors.code}</Text> : null}

            <Text style={styles.label}>Patente</Text>
            <TextInput
              style={[styles.input, errors.plate && styles.inputError]}
              value={plate}
              onChangeText={setPlate}
              placeholder="Ej. AB-CD-12"
              placeholderTextColor={ph}
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={15}
            />
            {errors.plate ? <Text style={styles.error}>{errors.plate}</Text> : null}

            <Text style={styles.label}>Capacidad (pasajeros)</Text>
            <TextInput
              style={[styles.input, errors.capacity && styles.inputError]}
              value={capacity}
              onChangeText={setCapacity}
              placeholder="40"
              placeholderTextColor={ph}
              keyboardType="number-pad"
              maxLength={3}
            />
            {errors.capacity ? <Text style={styles.error}>{errors.capacity}</Text> : null}

            <Text style={styles.label}>Línea</Text>
            <View style={styles.chips}>
              {activeLines.map((l) => (
                <Pressable
                  key={l.id}
                  onPress={() => pickLine(l.id)}
                  style={[styles.chip, { borderColor: l.color }, lineId === l.id && { backgroundColor: l.color }]}
                >
                  <Text style={[styles.chipText, lineId === l.id && { color: '#FFFFFF' }]}>{l.code}</Text>
                </Pressable>
              ))}
            </View>
            {errors.lineId ? <Text style={styles.error}>{errors.lineId}</Text> : null}

            {lineId !== null ? (
              <>
                <Text style={styles.label}>Recorrido</Text>
                {lineRoutes.length === 0 ? (
                  <Text style={styles.hint}>Esta línea no tiene recorridos. Crea uno en Red → Recorridos.</Text>
                ) : (
                  lineRoutes.map((r) => (
                    <Pressable
                      key={r.id}
                      onPress={() => setLineRouteId(r.id)}
                      style={[styles.option, lineRouteId === r.id && styles.optionActive]}
                    >
                      <Text style={[styles.optionText, lineRouteId === r.id && styles.optionTextActive]}>
                        {r.direction}
                      </Text>
                    </Pressable>
                  ))
                )}
                {errors.lineRouteId ? <Text style={styles.error}>{errors.lineRouteId}</Text> : null}
              </>
            ) : null}

            {creating ? (
              <Text style={styles.hint}>
                El vehículo nuevo queda operativo y aparece en el mapa cuando un conductor inicia un viaje.
              </Text>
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
    hint: { fontSize: 12, color: colors.text, opacity: 0.75, marginTop: 10 },
    generalError: {
      color: colors.error,
      fontSize: 13,
      marginTop: 14,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: 8,
      padding: 10,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      minWidth: 52,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 2,
      alignItems: 'center',
    },
    chipText: { fontWeight: '800', color: colors.text },
    option: {
      paddingVertical: 10,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      marginBottom: 8,
    },
    optionActive: { backgroundColor: colors.primary },
    optionText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
    optionTextActive: { color: colors.onPrimary },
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