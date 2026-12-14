import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import type { AdminStop } from '@/api/admin';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

type Props = {
  stopIds: number[]; // en orden: el primero es el inicio y el último el término
  onChange: (ids: number[]) => void;
  allStops: AdminStop[];
};

const MAX_SUGGESTIONS = 6;

// ADM-01: elige y ordena los paraderos de un recorrido.
export function StopSequenceEditor({ stopIds, onChange, allStops }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [search, setSearch] = useState('');

  const byId = useMemo(() => new Map(allStops.map((s) => [s.id, s])), [allStops]);

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= stopIds.length) return;
    const next = [...stopIds];
    [next[index], next[target]] = [next[target], next[index]];
    onChange(next);
  };
  const remove = (index: number) => onChange(stopIds.filter((_, i) => i !== index));
  const add = (id: number) => {
    onChange([...stopIds, id]);
    setSearch('');
  };

  // Solo se pueden agregar paraderos activos que aún no estén en el recorrido.
  const term = search.trim().toLowerCase();
  const suggestions = allStops
    .filter((s) => s.isActive && !stopIds.includes(s.id))
    .filter((s) => !term || s.code.toLowerCase().includes(term) || s.name.toLowerCase().includes(term))
    .slice(0, MAX_SUGGESTIONS);

  return (
    <View style={styles.wrapper}>
      {stopIds.length === 0 ? (
        <Text style={styles.muted}>Aún no hay paraderos. Agrega al menos 2.</Text>
      ) : null}

      {stopIds.map((id, index) => {
        const stop = byId.get(id);
        const role = index === 0 ? 'Inicio' : index === stopIds.length - 1 ? 'Término' : null;
        return (
          <View key={id} style={styles.row}>
            <Text style={styles.seq}>{index + 1}</Text>
            <View style={styles.rowInfo}>
              <Text style={styles.stopName}>
                {stop ? `${stop.code} · ${stop.name}` : `Paradero ${id}`}
              </Text>
              <Text style={styles.small}>
                {[role, stop && !stop.isActive ? 'Desactivado' : null].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Pressable
              style={[styles.iconButton, index === 0 && styles.iconDisabled]}
              onPress={() => move(index, -1)}
              disabled={index === 0}
              accessibilityLabel={`Subir paradero ${index + 1}`}
            >
              <Text style={styles.iconText}>▲</Text>
            </Pressable>
            <Pressable
              style={[styles.iconButton, index === stopIds.length - 1 && styles.iconDisabled]}
              onPress={() => move(index, 1)}
              disabled={index === stopIds.length - 1}
              accessibilityLabel={`Bajar paradero ${index + 1}`}
            >
              <Text style={styles.iconText}>▼</Text>
            </Pressable>
            <Pressable
              style={styles.iconButton}
              onPress={() => remove(index)}
              accessibilityLabel={`Quitar paradero ${index + 1}`}
            >
              <Text style={[styles.iconText, { color: colors.error }]}>✕</Text>
            </Pressable>
          </View>
        );
      })}

      <Text style={styles.addTitle}>Agregar paradero</Text>
      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder="Buscar por código o nombre"
        placeholderTextColor={colors.text + '88'}
        autoCorrect={false}
      />
      {suggestions.length === 0 ? (
        <Text style={styles.muted}>No hay paraderos disponibles con esa búsqueda.</Text>
      ) : (
        suggestions.map((s) => (
          <Pressable key={s.id} style={styles.suggestion} onPress={() => add(s.id)}>
            <Text style={styles.suggestionPlus}>+</Text>
            <Text style={styles.stopName}>{`${s.code} · ${s.name}`}</Text>
          </Pressable>
        ))
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    wrapper: { gap: 8 },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.secondary,
      borderRadius: 10,
      padding: 8,
    },
    seq: { width: 24, textAlign: 'center', fontWeight: '800', color: colors.primary },
    rowInfo: { flex: 1 },
    stopName: { fontSize: 14, fontWeight: '600', color: colors.text, flexShrink: 1 },
    small: { fontSize: 11, color: colors.text, opacity: 0.7 },
    muted: { fontSize: 13, color: colors.text, opacity: 0.75 },
    iconButton: {
      width: 32,
      height: 32,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: colors.secondary,
      alignItems: 'center',
      justifyContent: 'center',
    },
    iconDisabled: { opacity: 0.3 },
    iconText: { fontSize: 13, color: colors.primary, fontWeight: '700' },
    addTitle: { marginTop: 8, fontWeight: '600', color: colors.text },
    search: {
      backgroundColor: colors.white,
      borderColor: colors.secondary,
      borderWidth: 1,
      borderRadius: 8,
      padding: 12,
      color: colors.text,
    },
    suggestion: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      padding: 10,
      borderRadius: 10,
      borderWidth: 1,
      borderStyle: 'dashed',
      borderColor: colors.primary,
    },
    suggestionPlus: { fontSize: 18, fontWeight: '800', color: colors.primary },
  });