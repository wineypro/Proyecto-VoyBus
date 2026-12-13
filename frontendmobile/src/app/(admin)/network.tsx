import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AdminNav } from '@/components/AdminNav';
import { LinesPanel } from '@/components/admin/LinesPanel';
import { StopsPanel } from '@/components/admin/StopsPanel';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

type Section = 'lines' | 'stops' | 'routes';

const SECTIONS: { key: Section; label: string }[] = [
  { key: 'lines', label: 'Líneas' },
  { key: 'stops', label: 'Paraderos' },
  { key: 'routes', label: 'Recorridos' },
];

// ADM-01: gestión de la red de transporte (líneas, paraderos y recorridos).
export default function AdminNetworkScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [section, setSection] = useState<Section>('lines');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <AdminNav active="lines" />

      <Text style={styles.title}>Red de transporte</Text>
      <Text style={styles.subtitle}>Administra las líneas, los paraderos y los recorridos.</Text>

      <View style={styles.segments}>
        {SECTIONS.map((s) => (
          <Pressable
            key={s.key}
            style={[styles.segment, section === s.key && styles.segmentActive]}
            onPress={() => setSection(s.key)}
          >
            <Text style={[styles.segmentText, section === s.key && styles.segmentTextActive]}>
              {s.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {section === 'lines' ? <LinesPanel /> : null}
      {section === 'stops' ? <StopsPanel /> : null}
      {section === 'routes' ? (
        <View style={styles.card}>
          <Text style={styles.cardText}>Esta sección estará disponible en la siguiente parte.</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: 20, paddingTop: 50, paddingBottom: 40 },
    title: { fontSize: 24, fontWeight: '700', color: colors.primary, marginBottom: 4 },
    subtitle: { fontSize: 13, color: colors.text, opacity: 0.8, marginBottom: 16 },
    segments: { flexDirection: 'row', gap: 8, marginBottom: 16 },
    segment: {
      flex: 1,
      paddingVertical: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderColor: colors.primary,
      alignItems: 'center',
    },
    segmentActive: { backgroundColor: colors.primary },
    segmentText: { fontSize: 13, fontWeight: '700', color: colors.primary },
    segmentTextActive: { color: colors.onPrimary },
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.secondary,
    },
    cardText: { fontSize: 14, color: colors.text, opacity: 0.85 },
  });