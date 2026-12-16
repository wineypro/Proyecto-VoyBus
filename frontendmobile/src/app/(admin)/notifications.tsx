import { useMemo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { AdminNav } from '@/components/AdminNav';
import { NotificationsView } from '@/components/NotificationsView';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

export default function AdminNotificationsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <AdminNav active="notifications" />
      <NotificationsView
        title="Avisos de operación"
        subtitle="Turnos sin iniciar, incidencias, vehículos fuera de servicio y GPS atrasado."
      />
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingTop: 50, paddingBottom: 40 },
  });