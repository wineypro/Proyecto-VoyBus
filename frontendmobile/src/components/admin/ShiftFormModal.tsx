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

import { createAdminShift, updateAdminShift } from '@/api/admin';
import type { AdminDriver, AdminRoute, AdminShift, AdminVehicle } from '@/api/admin';
import { ApiError } from '@/api/client';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { combine, isValidTime, parseDateInput, toDateInput, toTimeInput } from './shiftTime';

type TripDraft = { key: number; lineRouteId: number | null; start: string; end: string };

type Props = {
  visible: boolean;
  shift: AdminShift | null; // null = crear
  defaultDate: string; // "YYYY-MM-DD"
  drivers: AdminDriver[];
  vehicles: AdminVehicle[];
  routes: AdminRoute[];
  onClose: () => void;
  onSaved: () => void;
};

const ASSIGNABLE = ['operativo', 'operativo con observaciones'];

const addMinutes = (time: string, minutes: number) => {
  const [h, m] = time.split(':').map(Number);
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59);
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
};

// ADM-03: formulario para crear o modificar un turno con sus viajes.
export function ShiftFormModal({ visible, shift, defaultDate, drivers, vehicles, routes, onClose, onSaved }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const creating = shift === null;

  const [date, setDate] = useState(defaultDate);
  const [start, setStart] = useState('08:00');
  const [end, setEnd] = useState('16:00');
  const [driverId, setDriverId] = useState<number | null>(null);
  const [vehicleId, setVehicleId] = useState<number | null>(null);
  const [trips, setTrips] = useState<TripDraft[]>([]);
  const [nextKey, setNextKey] = useState(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (shift) {
      const s = new Date(shift.plannedStartAt);
      setDate(toDateInput(s));
      setStart(toTimeInput(s));
      setEnd(toTimeInput(new Date(shift.plannedEndAt)));
      setDriverId(shift.driver?.id ?? null);
      setVehicleId(shift.vehicle?.id ?? null);
      setTrips(
        shift.trips.map((t, i) => ({
          key: i + 1,
          lineRouteId: t.lineRouteId,
          start: toTimeInput(new Date(t.plannedStartAt)),
          end: toTimeInput(new Date(t.plannedEndAt)),
        })),
      );
      setNextKey(shift.trips.length + 1);
    } else {
      setDate(defaultDate);
      setStart('08:00');
      setEnd('16:00');
      setDriverId(null);
      setVehicleId(null);
      setTrips([]);
      setNextKey(1);
    }
    setErrors({});
    setGeneral(null);
    setSaving(false);
  }, [visible, shift, defaultDate]);

  const activeDrivers = drivers.filter((d) => d.isActive || d.id === shift?.driver?.id);
  const assignable = vehicles.filter((v) => ASSIGNABLE.includes(v.operationalStatus) || v.id === shift?.vehicle?.id);
  const vehicle = assignable.find((v) => v.id === vehicleId) ?? null;
  const lineRoutes = vehicle ? routes.filter((r) => r.lineId === vehicle.lineId) : [];

  const pickVehicle = (id: number) => {
    if (id === vehicleId) return;
    setVehicleId(id);
    // Los viajes deben ser de la línea del vehículo: se limpian los que ya no corresponden.
    const v = assignable.find((x) => x.id === id);
    setTrips((prev) =>
      prev.map((t) => {
        const ok = v && routes.find((r) => r.id === t.lineRouteId)?.lineId === v.lineId;
        return ok ? t : { ...t, lineRouteId: null };
      }),
    );
  };

  const addTrip = () => {
    const last = trips[trips.length - 1];
    const tripStart = last && isValidTime(last.end) ? last.end : start;
    setTrips((prev) => [
      ...prev,
      { key: nextKey, lineRouteId: null, start: tripStart, end: isValidTime(tripStart) ? addMinutes(tripStart, 60) : '' },
    ]);
    setNextKey((k) => k + 1);
  };
  const updateTrip = (key: number, patch: Partial<TripDraft>) =>
    setTrips((prev) => prev.map((t) => (t.key === key ? { ...t, ...patch } : t)));
  const removeTrip = (key: number) => setTrips((prev) => prev.filter((t) => t.key !== key));

  const submit = async () => {
    const e: Record<string, string> = {};
    if (!parseDateInput(date)) e.date = 'Usa el formato AAAA-MM-DD, por ejemplo 2026-12-14';
    if (!isValidTime(start)) e.start = 'Hora inválida (HH:MM)';
    if (!isValidTime(end)) e.end = 'Hora inválida (HH:MM)';
    if (!e.start && !e.end && start.trim() >= end.trim()) {
      e.end = 'El término debe ser posterior al inicio (un turno no cruza la medianoche)';
    }
    if (driverId === null) e.driverId = 'Elige un conductor';
    if (vehicleId === null) e.vehicleId = 'Elige un vehículo';
    if (trips.length === 0) e.trips = 'Agrega al menos un viaje';
    trips.forEach((t, i) => {
      if (e.trips) return;
      if (t.lineRouteId === null) e.trips = `Elige el recorrido del viaje ${i + 1}`;
      else if (!isValidTime(t.start) || !isValidTime(t.end)) e.trips = `Revisa las horas del viaje ${i + 1} (HH:MM)`;
      else if (t.start.trim() >= t.end.trim()) e.trips = `El viaje ${i + 1} debe terminar después de iniciar`;
    });
    setErrors(e);
    setGeneral(null);
    if (Object.keys(e).length > 0) return;

    const body = {
      driverId: driverId as number,
      vehicleId: vehicleId as number,
      startAt: combine(date, start) as string,
      endAt: combine(date, end) as string,
      trips: trips.map((t) => ({
        lineRouteId: t.lineRouteId as number,
        startAt: combine(date, t.start) as string,
        endAt: combine(date, t.end) as string,
      })),
    };

    setSaving(true);
    try {
      if (shift) await updateAdminShift(shift.id, body);
      else await createAdminShift(body);
      onSaved();
    } catch (err) {
      // Los errores del servidor indican el campo en details.field.
      const field = err instanceof ApiError ? (err.details as { field?: string } | undefined)?.field : undefined;
      const message = err instanceof Error ? err.message : 'No se pudo guardar el turno';
      if (field && ['driverId', 'vehicleId', 'trips', 'endAt'].includes(field)) {
        setErrors({ [field === 'endAt' ? 'end' : field]: message });
        setGeneral(null);
      } else {
        setGeneral(message);
      }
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
            <Text style={styles.title}>{creating ? 'Nuevo turno' : 'Modificar turno'}</Text>

            <Text style={styles.label}>Fecha</Text>
            <TextInput
              style={[styles.input, errors.date && styles.inputError]}
              value={date}
              onChangeText={setDate}
              placeholder="AAAA-MM-DD"
              placeholderTextColor={ph}
              autoCorrect={false}
              maxLength={10}
            />
            {errors.date ? <Text style={styles.error}>{errors.date}</Text> : null}

            <Text style={styles.label}>Horario del turno</Text>
            <View style={styles.timeRow}>
              <TextInput
                style={[styles.input, styles.timeInput, errors.start && styles.inputError]}
                value={start}
                onChangeText={setStart}
                placeholder="08:00"
                placeholderTextColor={ph}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
              />
              <Text style={styles.sep}>a</Text>
              <TextInput
                style={[styles.input, styles.timeInput, errors.end && styles.inputError]}
                value={end}
                onChangeText={setEnd}
                placeholder="16:00"
                placeholderTextColor={ph}
                keyboardType="numbers-and-punctuation"
                maxLength={5}
              />
            </View>
            {errors.start ? <Text style={styles.error}>{errors.start}</Text> : null}
            {errors.end ? <Text style={styles.error}>{errors.end}</Text> : null}

            <Text style={styles.label}>Conductor</Text>
            {activeDrivers.length === 0 ? <Text style={styles.hint}>No hay conductores habilitados.</Text> : null}
            {activeDrivers.map((d) => (
              <Pressable
                key={d.id}
                onPress={() => setDriverId(d.id)}
                style={[styles.option, driverId === d.id && styles.optionActive]}
              >
                <Text style={[styles.optionText, driverId === d.id && styles.optionTextActive]}>
                  {`${d.driverCode} · ${d.name}`}
                </Text>
              </Pressable>
            ))}
            {errors.driverId ? <Text style={styles.error}>{errors.driverId}</Text> : null}

            <Text style={styles.label}>Vehículo</Text>
            {assignable.length === 0 ? <Text style={styles.hint}>No hay vehículos operativos.</Text> : null}
            {assignable.map((v) => (
              <Pressable
                key={v.id}
                onPress={() => pickVehicle(v.id)}
                style={[styles.option, vehicleId === v.id && styles.optionActive]}
              >
                <Text style={[styles.optionText, vehicleId === v.id && styles.optionTextActive]}>
                  {`${v.code} · ${v.plate} · ${v.lineCode ?? '—'}`}
                  {v.operationalStatus === 'operativo con observaciones' ? ' · con observaciones' : ''}
                </Text>
              </Pressable>
            ))}
            {errors.vehicleId ? <Text style={styles.error}>{errors.vehicleId}</Text> : null}

            <Text style={styles.label}>Viajes del turno</Text>
            {!vehicle ? <Text style={styles.hint}>Elige primero el vehículo: los viajes son de su línea.</Text> : null}
            {trips.map((t, i) => (
              <View key={t.key} style={styles.tripCard}>
                <View style={styles.tripHeader}>
                  <Text style={styles.tripTitle}>{`Viaje ${i + 1}`}</Text>
                  <Pressable onPress={() => removeTrip(t.key)} accessibilityLabel={`Quitar viaje ${i + 1}`}>
                    <Text style={styles.remove}>✕ Quitar</Text>
                  </Pressable>
                </View>
                {lineRoutes.length === 0 ? (
                  <Text style={styles.hint}>La línea del vehículo no tiene recorridos.</Text>
                ) : (
                  lineRoutes.map((r) => (
                    <Pressable
                      key={r.id}
                      onPress={() => updateTrip(t.key, { lineRouteId: r.id })}
                      style={[styles.option, t.lineRouteId === r.id && styles.optionActive]}
                    >
                      <Text style={[styles.optionText, t.lineRouteId === r.id && styles.optionTextActive]}>
                        {r.direction}
                      </Text>
                    </Pressable>
                  ))
                )}
                <View style={styles.timeRow}>
                  <TextInput
                    style={[styles.input, styles.timeInput]}
                    value={t.start}
                    onChangeText={(v) => updateTrip(t.key, { start: v })}
                    placeholder="08:00"
                    placeholderTextColor={ph}
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                  />
                  <Text style={styles.sep}>a</Text>
                  <TextInput
                    style={[styles.input, styles.timeInput]}
                    value={t.end}
                    onChangeText={(v) => updateTrip(t.key, { end: v })}
                    placeholder="09:00"
                    placeholderTextColor={ph}
                    keyboardType="numbers-and-punctuation"
                    maxLength={5}
                  />
                </View>
              </View>
            ))}
            <Pressable style={styles.addTrip} onPress={addTrip}>
              <Text style={styles.addTripText}>+ Agregar viaje</Text>
            </Pressable>
            {errors.trips ? <Text style={styles.error}>{errors.trips}</Text> : null}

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
      maxHeight: '94%',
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
    hint: { fontSize: 12, color: colors.text, opacity: 0.75, marginBottom: 6 },
    generalError: {
      color: colors.error,
      fontSize: 13,
      marginTop: 14,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: 8,
      padding: 10,
    },
    timeRow: { flexDirection: 'row', alignItems: 'center', gap: 10, width: '100%' },
    timeInput: { flex: 1, minWidth: 0, textAlign: 'center' },
    sep: { color: colors.text, fontWeight: '600' },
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
    tripCard: {
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.secondary,
      borderRadius: 12,
      padding: 12,
      marginBottom: 10,
      gap: 4,
    },
    tripHeader: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 },
    tripTitle: { fontWeight: '800', color: colors.text },
    remove: { color: colors.error, fontWeight: '700', fontSize: 12 },
    addTrip: {
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.primary,
      alignItems: 'center',
    },
    addTripText: { color: colors.primary, fontWeight: '800' },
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