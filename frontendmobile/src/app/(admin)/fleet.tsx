import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AdminNav } from '@/components/AdminNav';
import { DriversPanel } from '@/components/admin/DriversPanel';
import { VehiclesPanel } from '@/components/admin/VehiclesPanel';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

type Section = 'drivers' | 'vehicles';

const SECTIONS: { key: Section; label: string }[] = [
  { key: 'drivers', label: 'Conductores' },
  { key: 'vehicles', label: 'Vehículos' },
];

// ADM-02: gestión de la flota (conductores y vehículos).
export default function AdminFleetScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [section, setSection] = useState<Section>('drivers');

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <AdminNav active="fleet" />

      <Text style={styles.title}>Flota</Text>
      <Text style={styles.subtitle}>Administra los conductores y los vehículos.</Text>

      <View style={styles.segments}>
        {SECTIONS.map((s) => (
          <Pressable
            key={s.key}
            style={[styles.segment, section === s.key && styles.segmentActive]}
            onPress={() => setSection(s.key)}
          >
            <Text style={[styles.segmentText, section === s.key && styles.segmentTextActive]}>{s.label}</Text>
          </Pressable>
        ))}
      </View>

      {section === 'drivers' ? <DriversPanel /> : <VehiclesPanel />}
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
  });