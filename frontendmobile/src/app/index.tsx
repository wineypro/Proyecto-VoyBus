import { Redirect } from 'expo-router';
import { ActivityIndicator, View } from 'react-native';

import { useAuth } from '@/auth/AuthContext';
import { useTheme } from '@/theme/ThemeContext';

// Pantalla inicial: con sesión va al panel de su rol; sin sesión, al inicio de sesión.
export default function Index() {
  const { colors } = useTheme();
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (!user) return <Redirect href="/login" />;
  // Con sesión guardada, cada rol vuelve a su propio panel (igual que al iniciar sesión).
  if (user.role === 'administrador') return <Redirect href={'/(admin)' as never} />;
  if (user.role === 'conductor') return <Redirect href={'/(driver)' as never} />;
  return <Redirect href="/account" />;
}