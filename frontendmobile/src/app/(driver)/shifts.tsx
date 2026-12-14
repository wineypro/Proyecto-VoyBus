import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  DriverShiftDetail,
  DriverShiftsResponse,
  OperationalStatus,
  createDriverIncident,
  finishDriverShift,
  getDriverShifts,
  startDriverShift,
  updateDriverShiftJustification,
  updateDriverVehicleStatus,
} from '@/api/driver';
import { DriverNav } from '@/components/DriverNav';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

const STATUS_OPTIONS: OperationalStatus[] = [
  'operativo',
  'operativo con observaciones',
  'fuera de servicio',
];

const SHIFT_STATUS_LABELS: Record<DriverShiftDetail['status'], string> = {
  scheduled: 'Programado',
  in_progress: 'En curso',
  completed: 'Finalizado',
};

function formatDateTime(iso?: string | null) {
  if (!iso) return '--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--';
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export default function DriverShiftsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [data, setData] = useState<DriverShiftsResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [selectedStatus, setSelectedStatus] = useState<OperationalStatus>('operativo');
  const [statusReason, setStatusReason] = useState('');
  const [incidentText, setIncidentText] = useState('');
  const [justifications, setJustifications] = useState<Record<number, string>>({});

  const loadShifts = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await getDriverShifts();
      setData(res);

      const activeOrScheduled =
        res.shifts.find((s) => s.status === 'in_progress') ??
        res.shifts.find((s) => s.status === 'scheduled') ??
        res.shifts[0];

      if (activeOrScheduled?.vehicle?.operationalStatus) {
        setSelectedStatus(activeOrScheduled.vehicle.operationalStatus as OperationalStatus);
      }

      const initialJust: Record<number, string> = {};
      for (const s of res.shifts) {
        initialJust[s.id] = s.justification ?? '';
      }
      setJustifications(initialJust);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudieron cargar los turnos.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShifts();
  }, [loadShifts]);

  const handleStartShift = async (shiftId: number) => {
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await startDriverShift(shiftId, selectedStatus, statusReason);
      setInfoMsg(`Turno #${shiftId} iniciado con estado "${selectedStatus}".`);
      setStatusReason('');
      await loadShifts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo iniciar el turno.');
    } finally {
      setSubmitting(false);
    }
  };

  const executeFinishShift = async (shiftId: number) => {
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await finishDriverShift(shiftId, selectedStatus, statusReason);
      setInfoMsg(`Turno #${shiftId} finalizado con estado "${selectedStatus}".`);
      setStatusReason('');
      await loadShifts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo finalizar el turno.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleFinishShiftPress = (shiftId: number) => {
    if (Platform.OS === 'web') {
      if (
        typeof window !== 'undefined' &&
        window.confirm(`¿Deseas finalizar el turno #${shiftId} con estado "${selectedStatus}"?`)
      ) {
        executeFinishShift(shiftId);
      }
      return;
    }
    Alert.alert(
      'Finalizar turno',
      `¿Deseas finalizar el turno #${shiftId} registrando el vehículo como "${selectedStatus}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        { text: 'Finalizar', style: 'destructive', onPress: () => executeFinishShift(shiftId) },
      ],
    );
  };

  const handleUpdateVehicleStatus = async () => {
    if (selectedStatus !== 'operativo' && !statusReason.trim()) {
      setErrorMsg('Debes escribir un motivo u observación para cambiar a este estado.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await updateDriverVehicleStatus(selectedStatus, statusReason);
      setInfoMsg(`Estado del vehículo actualizado a "${selectedStatus}".`);
      setStatusReason('');
      await loadShifts();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo actualizar el estado del vehículo.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleReportIncident = async () => {
    if (incidentText.trim().length < 3) {
      setErrorMsg('Describe la incidencia con al menos 3 caracteres.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await createDriverIncident(incidentText);
      setIncidentText('');
      setInfoMsg('Incidencia registrada correctamente.');
      await loadShifts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo registrar la incidencia.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveJustification = async (shiftId: number) => {
    const text = (justifications[shiftId] ?? '').trim();
    if (text.length < 3) {
      setErrorMsg('Ingresa una justificación de al menos 3 caracteres.');
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await updateDriverShiftJustification(shiftId, text);
      setInfoMsg(`Justificación guardada para el turno #${shiftId}.`);
      await loadShifts();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la justificación.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <DriverNav active="shifts" />

      <Text style={styles.title}>Turnos y estado del vehículo</Text>
      <Text style={styles.subtitle}>
        Tolerancia de atraso configurada: {data?.delayToleranceMinutes ?? 10} minutos
      </Text>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {infoMsg && (
        <View style={styles.infoBox}>
          <Text style={styles.infoText}>{infoMsg}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>Cargando turnos...</Text>
        </View>
      ) : (
        <View style={styles.sectionGap}>
          {/* Estado operativo del vehículo */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Estado del vehículo</Text>
            <Text style={styles.muted}>
              Este estado se usa al actualizar manualmente o al iniciar/finalizar un turno.
            </Text>

            <View style={styles.statusRow}>
              {STATUS_OPTIONS.map((opt) => {
                const active = selectedStatus === opt;
                return (
                  <Pressable
                    key={opt}
                    style={[styles.statusChip, active && styles.statusChipActive]}
                    onPress={() => setSelectedStatus(opt)}
                  >
                    <Text style={[styles.statusChipText, active && styles.statusChipTextActive]}>
                      {opt}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TextInput
              style={styles.input}
              placeholder="Motivo u observación (obligatorio si no es operativo)"
              placeholderTextColor={colors.text + '80'}
              value={statusReason}
              onChangeText={setStatusReason}
            />

            <Pressable
              style={[styles.primaryBtn, submitting && styles.disabledBtn]}
              disabled={submitting}
              onPress={handleUpdateVehicleStatus}
            >
              <Text style={styles.primaryBtnText}>Guardar estado del vehículo</Text>
            </Pressable>
          </View>

          {/* Listado de turnos */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Tus turnos</Text>
            {!data?.shifts.length ? (
              <Text style={styles.muted}>No tienes turnos registrados.</Text>
            ) : (
              data.shifts.map((shift) => {
                const badgeLabel = shift.isDelayed
                  ? 'Con atraso'
                  : shift.isEarlyEnd
                    ? 'Término anticipado'
                    : SHIFT_STATUS_LABELS[shift.status];

                return (
                  <View key={shift.id} style={styles.shiftBox}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.shiftTitle}>
                        Turno #{shift.id} · {shift.vehicle?.code ?? 'Sin vehículo'}
                      </Text>
                      <View
                        style={[
                          styles.badge,
                          shift.isDelayed || shift.isEarlyEnd
                            ? styles.delayBadge
                            : styles.normalBadge,
                        ]}
                      >
                        <Text style={styles.badgeText}>{badgeLabel}</Text>
                      </View>
                    </View>

                    <Text style={styles.muted}>
                      Planificado: {formatDateTime(shift.plannedStartAt)} →{' '}
                      {formatDateTime(shift.plannedEndAt)}
                    </Text>
                    <Text style={styles.muted}>
                      Real: {formatDateTime(shift.actualStartAt)} →{' '}
                      {formatDateTime(shift.actualEndAt)}
                    </Text>
                    <Text style={styles.muted}>
                      Estado inicial: {shift.initialVehicleStatus ?? '--'} · Estado final:{' '}
                      {shift.finalVehicleStatus ?? '--'}
                    </Text>

                    {shift.isDelayed && (
                      <Text style={styles.delayText}>
                        Atraso detectado (inicio: {shift.startDelayMinutes ?? 0} min · término:{' '}
                        {shift.endDelayMinutes ?? 0} min).
                      </Text>
                    )}

                    {shift.isEarlyEnd && (
                      <Text style={styles.delayText}>
                        Término anticipado ({Math.abs(shift.endDelayMinutes ?? 0)} min antes de lo
                        planificado).
                      </Text>
                    )}

                    {shift.status === 'scheduled' && (
                      <Pressable
                        style={[styles.primaryBtn, submitting && styles.disabledBtn]}
                        disabled={submitting}
                        onPress={() => handleStartShift(shift.id)}
                      >
                        <Text style={styles.primaryBtnText}>Iniciar turno</Text>
                      </Pressable>
                    )}

                    {shift.status === 'in_progress' && (
                      <Pressable
                        style={[styles.dangerBtn, submitting && styles.disabledBtn]}
                        disabled={submitting}
                        onPress={() => handleFinishShiftPress(shift.id)}
                      >
                        <Text style={styles.dangerBtnText}>Finalizar turno</Text>
                      </Pressable>
                    )}

                    {/* Justificación de atraso / término anticipado */}
                    <View style={styles.justBox}>
                      <Text style={styles.metaLabel}>Justificación / observación del turno</Text>
                      <TextInput
                        style={styles.input}
                        placeholder="Ej: Congestión vehicular en Av. Grecia"
                        placeholderTextColor={colors.text + '80'}
                        value={justifications[shift.id] ?? ''}
                        onChangeText={(txt) =>
                          setJustifications((prev) => ({ ...prev, [shift.id]: txt }))
                        }
                      />
                      <Pressable
                        style={[styles.secondaryBtn, submitting && styles.disabledBtn]}
                        disabled={submitting}
                        onPress={() => handleSaveJustification(shift.id)}
                      >
                        <Text style={styles.secondaryBtnText}>Guardar justificación</Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })
            )}
          </View>

          {/* Reporte de incidencias */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Reportar incidencia</Text>
            <TextInput
              style={[styles.input, styles.multilineInput]}
              multiline
              placeholder="Describe la falla o incidencia del vehículo..."
              placeholderTextColor={colors.text + '80'}
              value={incidentText}
              onChangeText={setIncidentText}
            />
            <Pressable
              style={[styles.primaryBtn, submitting && styles.disabledBtn]}
              disabled={submitting}
              onPress={handleReportIncident}
            >
              <Text style={styles.primaryBtnText}>Registrar incidencia</Text>
            </Pressable>

            {data && data.incidents.length > 0 && (
              <View style={styles.historyWrap}>
                <Text style={styles.metaLabel}>Incidencias recientes</Text>
                {data.incidents.map((inc) => (
                  <View key={inc.id} style={styles.historyItem}>
                    <Text style={styles.historyText}>{inc.description}</Text>
                    <Text style={styles.muted}>{formatDateTime(inc.reportedAt)}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>

          {/* Historial de cambios de estado */}
          {data && data.statusLogs.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Historial de estados</Text>
              {data.statusLogs.map((log) => (
                <View key={log.id} style={styles.historyItem}>
                  <Text style={styles.historyText}>
                    {log.status} {log.reason ? `· ${log.reason}` : ''}
                  </Text>
                  <Text style={styles.muted}>{formatDateTime(log.changedAt)}</Text>
                </View>
              ))}
            </View>
          )}
        </View>
      )}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingTop: 50, paddingBottom: 40 },
    title: { fontSize: 24, fontWeight: '700', color: colors.primary, marginBottom: 4 },
    subtitle: { fontSize: 13, color: colors.text, opacity: 0.8, marginBottom: 16 },
    centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 10 },
    sectionGap: { gap: 14 },
    errorBox: {
      backgroundColor: colors.error,
      padding: 12,
      borderRadius: 10,
      marginBottom: 14,
    },
    errorText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
    infoBox: {
      backgroundColor: colors.primary,
      padding: 12,
      borderRadius: 10,
      marginBottom: 14,
    },
    infoText: { color: colors.onPrimary, fontWeight: '600', fontSize: 13 },
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 12,
    },
    sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
    muted: { fontSize: 12, color: colors.text, opacity: 0.75 },
    statusRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    statusChip: {
      paddingVertical: 8,
      paddingHorizontal: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.secondary,
      backgroundColor: colors.background,
    },
    statusChipActive: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
    },
    statusChipText: { fontSize: 12, fontWeight: '700', color: colors.text },
    statusChipTextActive: { color: colors.onPrimary },
    input: {
      borderWidth: 1,
      borderColor: colors.secondary,
      borderRadius: 10,
      paddingHorizontal: 12,
      paddingVertical: 10,
      backgroundColor: colors.background,
      color: colors.text,
      fontSize: 13,
    },
    multilineInput: { minHeight: 72, textAlignVertical: 'top' },
    shiftBox: {
      padding: 12,
      borderRadius: 12,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 8,
    },
    rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    shiftTitle: { fontSize: 15, fontWeight: '700', color: colors.text, flex: 1 },
    badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
    normalBadge: { backgroundColor: colors.primary },
    delayBadge: { backgroundColor: colors.accent },
    badgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '700' },
    delayText: { fontSize: 12, fontWeight: '700', color: colors.accent },
    justBox: { gap: 8, marginTop: 4 },
    metaLabel: { fontSize: 12, fontWeight: '700', color: colors.primary },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: 'center',
    },
    primaryBtnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 14 },
    secondaryBtn: {
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.primary,
      paddingVertical: 10,
      borderRadius: 10,
      alignItems: 'center',
    },
    secondaryBtnText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
    dangerBtn: {
      backgroundColor: colors.error,
      paddingVertical: 12,
      borderRadius: 10,
      alignItems: 'center',
    },
    dangerBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
    disabledBtn: { opacity: 0.5 },
    historyWrap: { gap: 8, marginTop: 4 },
    historyItem: {
      padding: 10,
      borderRadius: 10,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 2,
    },
    historyText: { fontSize: 13, fontWeight: '600', color: colors.text },
  });