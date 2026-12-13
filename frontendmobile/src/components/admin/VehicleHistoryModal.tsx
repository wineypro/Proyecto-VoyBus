import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { getAdminVehicleIncidents, getAdminVehicleStatusHistory } from '@/api/admin';
import type { AdminIncident, AdminStatusLog, AdminVehicle } from '@/api/admin';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

import { STATUS_LABEL, formatDateTime } from './vehicleStatus';

type Props = {
  vehicle: AdminVehicle | null; // null = cerrado
  onClose: () => void;
};

// ADM-02: incidentes reportados y cambios de estado de un vehículo.
export function VehicleHistoryModal({ vehicle, onClose }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [incidents, setIncidents] = useState<AdminIncident[] | null>(null);
  const [logs, setLogs] = useState<AdminStatusLog[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!vehicle) return;
    let cancelled = false;
    setIncidents(null);
    setLogs(null);
    setError(null);
    Promise.all([getAdminVehicleIncidents(vehicle.id), getAdminVehicleStatusHistory(vehicle.id)])
      .then(([inc, hist]) => {
        if (cancelled) return;
        setIncidents(inc);
        setLogs(hist);
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudo cargar el historial');
      });
    return () => {
      cancelled = true;
    };
  }, [vehicle]);

  const loading = vehicle !== null && !error && (incidents === null || logs === null);

  return (
    <Modal visible={vehicle !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.title}>Historial de {vehicle?.code}</Text>

            {loading ? <ActivityIndicator style={styles.loader} color={colors.primary} /> : null}
            {error ? <Text style={styles.generalError}>{error}</Text> : null}

            {incidents && logs ? (
              <>
                <Text style={styles.section}>Incidentes reportados</Text>
                {incidents.length === 0 ? <Text style={styles.muted}>No hay incidentes reportados.</Text> : null}
                {incidents.map((i) => (
                  <View key={i.id} style={styles.item}>
                    <Text style={styles.itemTitle}>{i.description}</Text>
                    <Text style={styles.muted}>
                      {formatDateTime(i.reportedAt)}
                      {i.driver ? ` · ${i.driver.name} (${i.driver.driverCode})` : ''}
                    </Text>
                  </View>
                ))}

                <Text style={styles.section}>Cambios de estado</Text>
                {logs.length === 0 ? <Text style={styles.muted}>Todavía no hay cambios de estado.</Text> : null}
                {logs.map((l) => (
                  <View key={l.id} style={styles.item}>
                    <Text style={styles.itemTitle}>{STATUS_LABEL[l.status] ?? l.status}</Text>
                    {l.reason ? <Text style={styles.reason}>{l.reason}</Text> : null}
                    <Text style={styles.muted}>
                      {formatDateTime(l.changedAt)}
                      {l.changedBy ? ` · ${l.changedBy}` : ''}
                    </Text>
                  </View>
                ))}
              </>
            ) : null}

            <Pressable style={styles.closeButton} onPress={onClose}>
              <Text style={styles.closeText}>Cerrar</Text>
            </Pressable>
          </ScrollView>
        </View>
      </View>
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
    content: { padding: 20, paddingBottom: 24, gap: 8 },
    title: { fontSize: 20, fontWeight: '700', color: colors.primary },
    section: { fontSize: 15, fontWeight: '800', color: colors.text, marginTop: 10 },
    loader: { marginVertical: 20 },
    item: {
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.secondary,
      borderRadius: 10,
      padding: 12,
      gap: 2,
    },
    itemTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
    reason: { fontSize: 13, color: colors.text },
    muted: { fontSize: 12, color: colors.text, opacity: 0.75 },
    generalError: {
      color: colors.error,
      fontSize: 13,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: 8,
      padding: 10,
    },
    closeButton: {
      marginTop: 16,
      paddingVertical: 12,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      alignItems: 'center',
    },
    closeText: { color: colors.primary, fontWeight: '700' },
  });