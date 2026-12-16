import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

type ActiveTab = 'home' | 'lines' | 'fleet' | 'shifts' | 'monitor' | 'notifications';

type Props = {
  active: ActiveTab;
};

export function AdminNav({ active }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();
  const { signOut } = useAuth();

  const navigateTo = (tab: ActiveTab, path: string) => {
    if (tab === active) return;
    router.replace(path as never);
  };

  const handleSignOut = async () => {
    await signOut();
    router.replace('/login');
  };

  return (
    <View style={styles.navBar}>
      <StatusBar style="light" />
      <Pressable
        style={[styles.navTab, active === 'home' && styles.navTabActive]}
        onPress={() => navigateTo('home', '/(admin)')}
      >
        <Text style={[styles.navTabText, active === 'home' && styles.navTabTextActive]}>
          Inicio
        </Text>
      </Pressable>

      <Pressable
        style={[styles.navTab, active === 'lines' && styles.navTabActive]}
        onPress={() => navigateTo('lines', '/(admin)/network')}
      >
        <Text style={[styles.navTabText, active === 'lines' && styles.navTabTextActive]}>
          Red
        </Text>
      </Pressable>

      <Pressable
        style={[styles.navTab, active === 'fleet' && styles.navTabActive]}
        onPress={() => navigateTo('fleet', '/(admin)/fleet')}
      >
        <Text style={[styles.navTabText, active === 'fleet' && styles.navTabTextActive]}>
          Flota
        </Text>
      </Pressable>

      <Pressable
        style={[styles.navTab, active === 'shifts' && styles.navTabActive]}
        onPress={() => navigateTo('shifts', '/(admin)/shifts')}
      >
        <Text style={[styles.navTabText, active === 'shifts' && styles.navTabTextActive]}>
          Turnos
        </Text>
      </Pressable>

      <Pressable
        style={[styles.navTab, active === 'monitor' && styles.navTabActive]}
        onPress={() => navigateTo('monitor', '/(admin)/monitor')}
      >
        <Text style={[styles.navTabText, active === 'monitor' && styles.navTabTextActive]}>
          Monitoreo
        </Text>
      </Pressable>

      <Pressable
        style={[styles.navTab, active === 'notifications' && styles.navTabActive]}
        onPress={() => navigateTo('notifications', '/(admin)/notifications')}
      >
        <Text
          style={[styles.navTabText, active === 'notifications' && styles.navTabTextActive]}
        >
          Avisos
        </Text>
      </Pressable>

      <Pressable style={styles.navTab} onPress={handleSignOut}>
        <Text style={styles.navTabText}>Salir</Text>
      </Pressable>
    </View>
  );
}

const makeStyles = (colors: Palette) => {
  const dark = colors.header !== colors.primary;
  return StyleSheet.create({
    navBar: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: 8,
      marginHorizontal: -20,
      marginTop: -50,
      marginBottom: 18,
      paddingTop: 50,
      paddingHorizontal: 20,
      paddingBottom: 16,
      backgroundColor: colors.header,
    },
    navTab: {
      flexGrow: 1,
      minWidth: 64,
      paddingVertical: 10,
      paddingHorizontal: 8,
      borderRadius: 10,
      backgroundColor: 'rgba(255,255,255,0.18)',
      borderWidth: 1,
      borderColor: 'rgba(255,255,255,0.35)',
      alignItems: 'center',
    },
    navTabActive: {
      backgroundColor: dark ? colors.primary : '#FFFFFF',
      borderColor: dark ? colors.primary : '#FFFFFF',
    },
    navTabText: {
      fontSize: 13,
      fontWeight: '700',
      color: colors.onPrimary,
    },
    navTabTextActive: {
      color: dark ? colors.onPrimary : colors.primary,
    },
  });
};