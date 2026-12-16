import { useMemo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { DriverNav } from '@/components/DriverNav';
import { NotificationsView } from '@/components/NotificationsView';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

export default function DriverNotificationsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <DriverNav active="notifications" />
      <NotificationsView
        title="Avisos del conductor"
        subtitle="Proximidad de turnos, cambios de asignación, GPS e incidencias del vehículo."
      />
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingTop: 50, paddingBottom: 40 },
  });