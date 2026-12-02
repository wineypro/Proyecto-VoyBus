import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { getLines } from '@/api/lines';
import { getStops } from '@/api/stops';
import { ActiveVehicle, getActiveVehicles } from '@/api/vehicles';
import { OsmMap } from '@/components/OsmMap';
import { RiderNav } from '@/components/RiderNav';
import { useAsync } from '@/hooks/useAsync';
import { t } from '@/i18n';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

export default function LinesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();

  const { data: lines, error, loading, reload } = useAsync(getLines);
  const { data: stops } = useAsync(() => getStops());
  const [vehicles, setVehicles] = useState<ActiveVehicle[]>([]);
  const [query, setQuery] = useState('');
  const [selectedLineId, setSelectedLineId] = useState<number | null>(null);
  const [selectedVehicle, setSelectedVehicle] = useState<ActiveVehicle | null>(null);

  // Carga inicial y actualización automática cada 10s de los buses en circulación (RED-03)
  useEffect(() => {
    let active = true;
    const fetchVehicles = () => {
      getActiveVehicles(selectedLineId ? { lineId: selectedLineId } : undefined)
        .then((list) => {
          if (active) setVehicles(list);
        })
        .catch(() => {});
    };
    fetchVehicles();
    const timer = setInterval(fetchVehicles, 10000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [selectedLineId]);

  const filteredLines = useMemo(() => {
    const list = lines ?? [];
    const trimmed = query.trim().toLowerCase();
    if (!trimmed) return list;
    return list.filter(
      (line) =>
        line.code.toLowerCase().includes(trimmed) ||
        line.name.toLowerCase().includes(trimmed),
    );
  }, [lines, query]);

  const mapMarkers = useMemo(
    () =>
      (stops ?? []).map((s) => ({
        id: s.id,
        label: s.code,
        latitude: s.latitude,
        longitude: s.longitude,
      })),
    [stops],
  );

  const mapVehicles = useMemo(
    () =>
      vehicles.map((v) => ({
        id: v.id,
        code: v.code,
        lineCode: v.lineCode,
        color: v.lineColor,
        latitude: v.latitude,
        longitude: v.longitude,
      })),
    [vehicles],
  );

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
        <RiderNav active="lines" />
      </View>

      {/* Mapa protagonista: ocupa la mayor parte de la pantalla */}
      <View style={styles.mapContainer}>
        <OsmMap
          markers={mapMarkers}
          vehicles={mapVehicles}
          markerColor={colors.primary}
          selectedColor={colors.accent}
          textColor={colors.text}
          onSelect={(stopId) => router.push(`./stops/${stopId}`)}
          onSelectVehicle={(vehicleId) => {
            const found = vehicles.find((v) => v.id === vehicleId) ?? null;
            setSelectedVehicle(found);
          }}
        />

        {/* Buscador flotante compacto sobre el mapa */}
        <View style={styles.floatingSearch}>
          <TextInput
            style={styles.searchInput}
            placeholder={t.lines.searchPlaceholder}
            placeholderTextColor={colors.primary}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
          />
          <View style={styles.liveBadge}>
            <Text style={styles.liveBadgeText}>🚌 {vehicles.length} en servicio</Text>
          </View>
        </View>

        {/* Ficha flotante cuando el usuario toca un bus en el mapa */}
        {selectedVehicle && (
          <View style={styles.vehicleToast}>
            <View style={[styles.badge, { backgroundColor: selectedVehicle.lineColor }]}>
              <Text style={styles.badgeText}>{selectedVehicle.lineCode}</Text>
            </View>
            <View style={styles.vehicleInfo}>
              <Text style={styles.vehicleTitle}>
                {selectedVehicle.code} · {selectedVehicle.plate}
              </Text>
              <Text style={styles.vehicleSub}>
                {selectedVehicle.direction ?? selectedVehicle.lineName}
              </Text>
            </View>
            <Pressable
              style={styles.smallAction}
              onPress={() => router.push(`./lines/${selectedVehicle.lineId}`)}
            >
              <Text style={styles.smallActionText}>Ver ruta</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Panel inferior compacto con carrusel horizontal de líneas */}
      <View style={styles.bottomSheet}>
        <View style={styles.sheetHeader}>
          <Text style={styles.sheetTitle}>{t.lines.title}</Text>
          {selectedLineId && (
            <Pressable onPress={() => setSelectedLineId(null)}>
              <Text style={styles.clearFilter}>Ver todas</Text>
            </Pressable>
          )}
        </View>

        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={filteredLines}
          keyExtractor={(l) => String(l.id)}
          contentContainerStyle={styles.cardsRow}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              {query.trim() ? t.lines.noSearchResults : t.lines.empty}
            </Text>
          }
          renderItem={({ item }) => {
            const isSuspended = item.status === 'suspended';
            const isSelected = selectedLineId === item.id;
            return (
              <Pressable
                style={[styles.card, isSelected && styles.cardSelected]}
                onPress={() => setSelectedLineId(isSelected ? null : item.id)}
              >
                <View style={styles.cardTop}>
                  <View style={[styles.badge, { backgroundColor: item.color }]}>
                    <Text style={styles.badgeText}>{item.code}</Text>
                  </View>
                  <View
                    style={[
                      styles.statusDot,
                      { backgroundColor: isSuspended ? colors.accent : colors.primary },
                    ]}
                  />
                  <Pressable
                    style={styles.detailChip}
                    onPress={() => router.push(`./lines/${item.id}`)}
                  >
                    <Text style={styles.detailChipText}>Detalle →</Text>
                  </Pressable>
                </View>

                <Text style={styles.cardTitle} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.routeText} numberOfLines={1}>
                  {item.origin} → {item.destination}
                </Text>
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
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    searchInput: {
      flex: 1,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.secondary,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      fontSize: 14,
      color: colors.text,
    },
    liveBadge: {
      backgroundColor: colors.primary,
      paddingHorizontal: 10,
      paddingVertical: 10,
      borderRadius: 12,
    },
    liveBadgeText: {
      color: colors.onPrimary,
      fontSize: 12,
      fontWeight: '700',
    },
    vehicleToast: {
      position: 'absolute',
      bottom: 12,
      left: 14,
      right: 14,
      backgroundColor: colors.white,
      borderRadius: 12,
      padding: 10,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      borderWidth: 1,
      borderColor: colors.secondary,
    },
    vehicleInfo: { flex: 1 },
    vehicleTitle: { color: colors.text, fontWeight: '700', fontSize: 14 },
    vehicleSub: { color: colors.primary, fontSize: 12 },
    smallAction: {
      backgroundColor: colors.primary,
      paddingHorizontal: 10,
      paddingVertical: 6,
      borderRadius: 8,
    },
    smallActionText: { color: colors.onPrimary, fontSize: 12, fontWeight: '700' },
    bottomSheet: {
      backgroundColor: colors.background,
      borderTopWidth: 1,
      borderTopColor: colors.secondary,
      paddingTop: 10,
      paddingBottom: 14,
    },
    sheetHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 16,
      marginBottom: 8,
    },
    sheetTitle: { fontSize: 16, fontWeight: '700', color: colors.primary },
    clearFilter: { fontSize: 13, fontWeight: '700', color: colors.accent },
    cardsRow: { paddingHorizontal: 14, gap: 10 },
    card: {
      width: 230,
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
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    badge: {
      minWidth: 38,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 8,
      alignItems: 'center',
    },
    badgeText: { color: colors.onPrimary, fontWeight: '700', fontSize: 13 },
    statusDot: { width: 8, height: 8, borderRadius: 4 },
    detailChip: {
      marginLeft: 'auto',
      backgroundColor: colors.secondary,
      paddingHorizontal: 8,
      paddingVertical: 4,
      borderRadius: 6,
    },
    detailChipText: { color: colors.text, fontSize: 11, fontWeight: '700' },
    cardTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
    routeText: { color: colors.primary, fontSize: 12 },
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