import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { getDelayTolerance, setDelayTolerance } from '@/api/admin';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

// ADM-03: margen de tolerancia (en minutos) usado para identificar atrasos.
export function ToleranceCard() {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [saved, setSaved] = useState<number | null>(null);
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    getDelayTolerance()
      .then((r) => {
        if (cancelled) return;
        setSaved(r.minutes);
        setValue(String(r.minutes));
      })
      .catch((e) => {
        if (!cancelled) setError(e instanceof Error ? e.message : 'No se pudo cargar el margen');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const save = async () => {
    setNotice(null);
    if (!/^\d+$/.test(value.trim())) {
      setError('Ingresa un número entero de minutos');
      return;
    }
    const minutes = Number(value.trim());
    if (minutes > 120) {
      setError('El margen admite hasta 120 minutos');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const r = await setDelayTolerance(minutes);
      setSaved(r.minutes);
      setNotice('Margen guardado');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo guardar el margen');
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Margen de tolerancia de atrasos</Text>
      <Text style={styles.help}>
        Minutos de diferencia con la hora prevista de un viaje antes de considerarlo atrasado.
        {saved !== null ? ` Actual: ${saved} min.` : ''}
      </Text>
      <View style={styles.row}>
        <TextInput
          style={[styles.input, error && styles.inputError]}
          value={value}
          onChangeText={(t) => {
            setValue(t);
            setError(null);
            setNotice(null);
          }}
          placeholder="10"
          placeholderTextColor={colors.text + '88'}
          keyboardType="number-pad"
          maxLength={3}
        />
        <Text style={styles.unit}>min</Text>
        <Pressable style={[styles.button, saving && styles.buttonBusy]} onPress={save} disabled={saving}>
          <Text style={styles.buttonText}>{saving ? 'Guardando…' : 'Guardar'}</Text>
        </Pressable>
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {notice ? <Text style={styles.notice}>{notice}</Text> : null}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 8,
    },
    title: { fontSize: 15, fontWeight: '800', color: colors.text },
    help: { fontSize: 12, color: colors.text, opacity: 0.75 },
    row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    input: {
      width: 80,
      backgroundColor: colors.background,
      borderColor: colors.secondary,
      borderWidth: 1,
      borderRadius: 8,
      padding: 10,
      color: colors.text,
      textAlign: 'center',
    },
    inputError: { borderColor: colors.error },
    unit: { color: colors.text, fontWeight: '600' },
    button: {
      marginLeft: 'auto',
      paddingVertical: 10,
      paddingHorizontal: 16,
      borderRadius: 10,
      backgroundColor: colors.accent,
    },
    buttonBusy: { opacity: 0.6 },
    buttonText: { color: colors.onAccent, fontWeight: '800', fontSize: 13 },
    error: { color: colors.error, fontSize: 12 },
    notice: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  });