import { useMemo } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { NotificationsView } from '@/components/NotificationsView';
import { RiderNav } from '@/components/RiderNav';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

export default function RiderNotificationsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <RiderNav active="notifications" />
      <NotificationsView
        title="Avisos de viaje"
        subtitle="Paraderos próximos, incidencias en tu recorrido y estado de tus líneas favoritas."
      />
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingTop: 50, paddingBottom: 40 },
  });