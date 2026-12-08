import { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { DriverNav } from '@/components/DriverNav';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

export default function DriverHomeScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const { user } = useAuth();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <DriverNav active="home" />

      <Text style={styles.title}>Panel del Conductor</Text>
      <Text style={styles.subtitle}>
        Sesión activa: {user?.name ?? 'Conductor'} ({user?.email})
      </Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Módulo en construcción</Text>
        <Text style={styles.cardText}>
          Aquí podrás consultar tu asignación, iniciar y finalizar viajes con GPS, recibir alertas
          de parada y gestionar tus turnos y estado del vehículo (VEH-01 a VEH-03).
        </Text>
      </View>
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingTop: 50, paddingBottom: 40 },
    title: { fontSize: 24, fontWeight: '700', color: colors.primary, marginBottom: 4 },
    subtitle: { fontSize: 13, color: colors.text, opacity: 0.8, marginBottom: 16 },
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 8,
    },
    cardTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
    cardText: { fontSize: 14, color: colors.text, opacity: 0.85 },
  });