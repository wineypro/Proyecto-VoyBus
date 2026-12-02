import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { getStops } from '@/api/stops';
import { OsmMap } from '@/components/OsmMap';
import { RiderNav } from '@/components/RiderNav';
import { useAsync } from '@/hooks/useAsync';
import { t } from '@/i18n';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

export default function StopsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const { data, error, loading, reload } = useAsync(() => getStops());
  const [query, setQuery] = useState('');
  const [selectedStopId, setSelectedStopId] = useState<number | null>(null);

  const filteredStops = useMemo(() => {
    const list = data ?? [];
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return list;
    return list.filter(
      (stop) =>
        stop.code.toLowerCase().includes(trimmed) ||
        stop.name.toLowerCase().includes(trimmed),
    );
  }, [data, query]);

  const selectedStop =
    filteredStops.find((s) => s.id === selectedStopId) ?? filteredStops[0] ?? null;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.text}>{t.common.loading}</Text>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.text}>{error}</Text>
        <Pressable style={styles.button} onPress={reload}>
          <Text style={styles.buttonText}>{t.common.retry}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.navWrapper}>
        <RiderNav active="stops" />
      </View>

      {/* Mapa protagonista: ocupa la mayor parte de la pantalla */}
      <View style={styles.mapContainer}>
        <OsmMap
          markers={filteredStops.map((s) => ({
            id: s.id,
            label: s.code,
            latitude: s.latitude,
            longitude: s.longitude,
          }))}
          markerColor={colors.primary}
          selectedColor={colors.accent}
          textColor={colors.text}
          selectedId={selectedStop?.id ?? null}
          onSelect={(id) => setSelectedStopId(id)}
        />

        <View style={styles.floatingSearch}>
          <TextInput
            style={styles.searchInput}
            placeholder={t.stops.searchPlaceholder}
            placeholderTextColor={colors.primary}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
          />
        </View>
      </View>

      {/* Panel inferior compacto con los paraderos */}
      <View style={styles.bottomSheet}>
        <Text style={styles.sheetTitle}>{t.stops.title}</Text>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={filteredStops}
          keyExtractor={(s) => String(s.id)}
          contentContainerStyle={styles.cardsRow}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {query.trim() ? t.stops.noSearchResults : t.stops.empty}
            </Text>
          }
          renderItem={({ item }) => {
            const isSelected = selectedStop?.id === item.id;
            return (
              <Pressable
                style={[styles.card, isSelected && styles.cardSelected]}
                onPress={() => setSelectedStopId(item.id)}
              >
                <View style={styles.cardTop}>
                  <View style={styles.codeBadge}>
                    <Text style={styles.codeBadgeText}>{item.code}</Text>
                  </View>
                  <Pressable
                    style={styles.detailChip}
                    onPress={() => router.push(`./stops/${item.id}`)}
                  >
                    <Text style={styles.detailChipText}>Detalle →</Text>
                  </Pressable>
                </View>

                <Text style={styles.cardTitle} numberOfLines={1}>
                  {item.name}
                </Text>

                <View style={styles.linesRow}>
                  {item.lines.map((line) => (
                    <View
                      key={`${item.id}-${line.id}`}
                      style={[styles.linePill, { backgroundColor: line.color }]}
                    >
                      <Text style={styles.linePillText}>{line.code}</Text>
                    </View>
                  ))}
                </View>
              </Pressable>
            );
          }}
        />
      </View>
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    navWrapper: { paddingHorizontal: 20, paddingTop: 50 },
    center: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      gap: 12,
      backgroundColor: colors.background,
    },
    mapContainer: {
      flex: 1,
      position: 'relative',
      marginTop: -18,
    },
    floatingSearch: {
      position: 'absolute',
      top: 12,
      left: 14,
      right: 14,
    },
    searchInput: {
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.secondary,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 14,
      color: colors.text,
    },
    bottomSheet: {
      backgroundColor: colors.background,
      borderTopWidth: 1,
      borderTopColor: colors.secondary,
      paddingTop: 10,
      paddingBottom: 14,
    },
    sheetTitle: {
      fontSize: 16,
      fontWeight: '700',
      color: colors.primary,
      paddingHorizontal: 16,
      marginBottom: 8,
    },
    cardsRow: { paddingHorizontal: 14, gap: 10 },
    card: {
      width: 210,
      backgroundColor: colors.white,
      padding: 12,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 6,
    },
    cardSelected: {
      borderColor: colors.accent,
      borderWidth: 2,
    },
    cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    codeBadge: {
      backgroundColor: colors.primary,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
    },
    codeBadgeText: { color: colors.onPrimary, fontWeight: '700', fontSize: 12 },
    detailChip: {
      backgroundColor: colors.secondary,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
    },
    detailChipText: { color: colors.text, fontSize: 11, fontWeight: '700' },
    cardTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
    linesRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
    linePill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 },
    linePillText: { color: colors.onPrimary, fontSize: 11, fontWeight: '700' },
    text: { color: colors.text, fontSize: 16 },
    emptyText: { color: colors.text, fontSize: 14, paddingHorizontal: 16 },
    button: {
      backgroundColor: colors.primary,
      paddingHorizontal: 20,
      paddingVertical: 10,
      borderRadius: 10,
    },
    buttonText: { color: colors.onPrimary, fontWeight: '600' },
  });