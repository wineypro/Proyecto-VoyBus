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

import { OPERATING_DAYS, createAdminRoute, updateAdminRoute } from '@/api/admin';
import type { AdminLine, AdminRoute, AdminStop } from '@/api/admin';
import { ApiError } from '@/api/client';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { StopSequenceEditor } from './StopSequenceEditor';

type Field = 'lineId' | 'direction' | 'operatingDays' | 'schedule' | 'stopIds';
type FieldErrors = Partial<Record<Field, string>>;

type Props = {
  visible: boolean;
  route: AdminRoute | null; // null = crear un recorrido nuevo
  lines: AdminLine[];
  allStops: AdminStop[];
  defaultLineId: number | null;
  onClose: () => void;
  onSaved: () => void;
};

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

function validate(v: {
  lineId: number | null;
  creating: boolean;
  direction: string;
  start: string;
  end: string;
  stopIds: number[];
}): FieldErrors {
  const e: FieldErrors = {};
  if (v.creating && v.lineId === null) e.lineId = 'Elige una línea';
  const direction = v.direction.trim();
  if (!direction) e.direction = 'El sentido es obligatorio';
  else if (direction.length > 60) e.direction = 'El sentido admite hasta 60 caracteres';

  if (!TIME.test(v.start.trim()) || !TIME.test(v.end.trim())) {
    e.schedule = 'Usa el formato HH:MM, por ejemplo 06:00 y 22:00';
  } else if (v.start.trim() >= v.end.trim()) {
    e.schedule = 'La hora de inicio debe ser anterior a la de término';
  }
  if (v.creating && v.stopIds.length < 2) {
    e.stopIds = 'Un recorrido necesita al menos 2 paraderos (inicio y término)';
  }
  return e;
}

function backendErrors(err: unknown): { fields: FieldErrors; general: string | null } {
  if (!(err instanceof ApiError)) return { fields: {}, general: 'No se pudo guardar el recorrido' };
  const known: Field[] = ['lineId', 'direction', 'operatingDays', 'schedule', 'stopIds'];
  const fields: FieldErrors = {};
  const details = err.details as unknown;
  if (err.code === 'DUPLICATE_DIRECTION') {
    fields.direction = err.message;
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

// ADM-01: formulario para crear un recorrido o editar su sentido, días y horario.
// Al editar, los paraderos se cambian en su propia ventana.
export function RouteFormModal({ visible, route, lines, allStops, defaultLineId, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const creating = route === null;

  const [lineId, setLineId] = useState<number | null>(null);
  const [direction, setDirection] = useState('');
  const [days, setDays] = useState<string>(OPERATING_DAYS[0]);
  const [start, setStart] = useState('06:00');
  const [end, setEnd] = useState('22:00');
  const [stopIds, setStopIds] = useState<number[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    const [s, e] = (route?.schedule ?? '06:00 - 22:00').split(' - ');
    setLineId(route?.lineId ?? defaultLineId);
    setDirection(route?.direction ?? '');
    setDays(route?.operatingDays ?? OPERATING_DAYS[0]);
    setStart(s ?? '06:00');
    setEnd(e ?? '22:00');
    setStopIds([]);
    setErrors({});
    setGeneral(null);
    setSaving(false);
  }, [visible, route, defaultLineId]);

  const submit = async () => {
    const found = validate({ lineId, creating, direction, start, end, stopIds });
    setErrors(found);
    setGeneral(null);
    if (Object.keys(found).length > 0) return;

    setSaving(true);
    try {
      const schedule = `${start.trim()} - ${end.trim()}`;
      if (route) {
        await updateAdminRoute(route.id, {
          direction: direction.trim(),
          operatingDays: days,
          schedule,
        });
      } else {
        await createAdminRoute({
          lineId: lineId as number,
          direction: direction.trim(),
          operatingDays: days,
          schedule,
          stopIds,
        });
      }
      onSaved();
    } catch (e) {
      const parsed = backendErrors(e);
      setErrors(parsed.fields);
      setGeneral(parsed.general);
    } finally {
      setSaving(false);
    }
  };

  const activeLines = lines.filter((l) => l.isActive);
  const placeholderColor = colors.text + '88';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <View style={styles.sheet}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.title}>
              {creating ? 'Nuevo recorrido' : `Editar ${route?.lineCode} · ${route?.direction}`}
            </Text>

            {creating ? (
              <>
                <Text style={styles.label}>Línea</Text>
                <View style={styles.chips}>
                  {activeLines.map((l) => (
                    <Pressable
                      key={l.id}
                      onPress={() => setLineId(l.id)}
                      style={[
                        styles.chip,
                        { borderColor: l.color },
                        lineId === l.id && { backgroundColor: l.color },
                      ]}
                    >
                      <Text style={[styles.chipText, lineId === l.id && { color: '#FFFFFF' }]}>
                        {l.code}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {activeLines.length === 0 ? (
                  <Text style={styles.small}>No hay líneas activas. Activa o crea una línea primero.</Text>
                ) : null}
                {errors.lineId ? <Text style={styles.error}>{errors.lineId}</Text> : null}
              </>
            ) : null}

            <Text style={styles.label}>Sentido</Text>
            <View style={styles.chips}>
              {['Ida', 'Regreso'].map((d) => (
                <Pressable
                  key={d}
                  onPress={() => setDirection(d)}
                  style={[styles.optionChip, direction.trim() === d && styles.optionChipActive]}
                >
                  <Text style={[styles.optionText, direction.trim() === d && styles.optionTextActive]}>
                    {d}
                  </Text>
                </Pressable>
              ))}
            </View>
            <TextInput
              style={[styles.input, errors.direction && styles.inputError]}
              value={direction}
              onChangeText={setDirection}
              placeholder="Ej. Ida"
              placeholderTextColor={placeholderColor}
              maxLength={60}
            />
            {errors.direction ? <Text style={styles.error}>{errors.direction}</Text> : null}

            <Text style={styles.label}>Días de funcionamiento</Text>
            <View style={styles.chips}>
              {OPERATING_DAYS.map((d) => (
                <Pressable
                  key={d}
                  onPress={() => setDays(d)}
                  style={[styles.optionChip, days === d && styles.optionChipActive]}
                >
                  <Text style={[styles.optionText, days === d && styles.optionTextActive]}>{d}</Text>
                </Pressable>
              ))}
            </View>
            {errors.operatingDays ? <Text style={styles.error}>{errors.operatingDays}</Text> : null}

            <Text style={styles.label}>Horario (inicio y término)</Text>
            <View style={styles.timeRow}>
              <TextInput
                style={[styles.input, styles.timeInput, errors.schedule && styles.inputError]}
                value={start}
                onChangeText={setStart}
                placeholder="06:00"
                placeholderTextColor={placeholderColor}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
              />
              <Text style={styles.timeSep}>a</Text>
              <TextInput
                style={[styles.input, styles.timeInput, errors.schedule && styles.inputError]}
                value={end}
                onChangeText={setEnd}
                placeholder="22:00"
                placeholderTextColor={placeholderColor}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
              />
            </View>
            {errors.schedule ? <Text style={styles.error}>{errors.schedule}</Text> : null}

            {creating ? (
              <>
                <Text style={styles.label}>Paraderos en orden</Text>
                <StopSequenceEditor stopIds={stopIds} onChange={setStopIds} allStops={allStops} />
                {errors.stopIds ? <Text style={styles.error}>{errors.stopIds}</Text> : null}
              </>
            ) : (
              <Text style={styles.small}>
                Para cambiar los paraderos usa el botón "Paraderos" del recorrido.
              </Text>
            )}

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
    small: { fontSize: 12, color: colors.text, opacity: 0.75, marginTop: 14 },
    generalError: {
      color: colors.error,
      fontSize: 13,
      marginTop: 14,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: 8,
      padding: 10,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 },
    chip: {
      minWidth: 52,
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 2,
      alignItems: 'center',
    },
    chipText: { fontWeight: '800', color: colors.text },
    optionChip: {
      paddingVertical: 9,
      paddingHorizontal: 14,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
    },
    optionChipActive: { backgroundColor: colors.primary },
    optionText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
    optionTextActive: { color: colors.onPrimary },
    timeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%' },
    timeInput: { flex: 1, minWidth: 0, textAlign: 'center' },
    timeSep: { color: colors.text, fontWeight: '600' },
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