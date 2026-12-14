import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';

import { AdminNav } from '@/components/AdminNav';
import { ShiftsPanel } from '@/components/admin/ShiftsPanel';
import { ToleranceCard } from '@/components/admin/ToleranceCard';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

// ADM-03: gestión de turnos y asignaciones, y margen de tolerancia de atrasos.
export default function AdminShiftsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <AdminNav active="shifts" />

      <Text style={styles.title}>Turnos</Text>
      <Text style={styles.subtitle}>Asigna conductor, vehículo y viajes. La asignación aparece en la app del conductor.</Text>

      <ToleranceCard />

      <Text style={styles.section}>Turnos del día</Text>
      <ShiftsPanel />
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingTop: 50, paddingBottom: 40, gap: 12 },
    title: { fontSize: 24, fontWeight: '700', color: colors.primary },
    subtitle: { fontSize: 13, color: colors.text, opacity: 0.8 },
    section: { fontSize: 16, fontWeight: '800', color: colors.text, marginTop: 8 },
  });