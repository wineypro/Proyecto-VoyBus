import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import {
  NotificationItem,
  getNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '@/api/notifications';
import { useTheme } from '@/theme/ThemeContext';
import type { Palette } from '@/theme/ThemeContext';

type Props = {
  title?: string;
  subtitle?: string;
};

function formatDateTime(iso?: string | null) {
  if (!iso) return '--';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '--';
  return `${date.toLocaleDateString()} ${date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

function normalizeRoute(route: string) {
  return route.replace(/^\/\(rider\)/, '') || '/';
}

export function NotificationsView({
  title = 'Avisos y notificaciones',
  subtitle = 'Eventos recientes de tu cuenta y operación.',
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadNotifications = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);
    setErrorMsg(null);
    try {
      const res = await getNotifications();
      setItems(res.items);
      setUnreadCount(res.unreadCount);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron cargar las notificaciones.',
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadNotifications(false);
    const timer = setInterval(() => loadNotifications(true), 15000);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  const handlePressItem = async (item: NotificationItem) => {
    if (!item.readAt) {
      try {
        const res = await markNotificationRead(item.id);
        setItems((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, readAt: res.readAt } : n)),
        );
        setUnreadCount((prev) => Math.max(0, prev - 1));
      } catch {
        // Si falla el marcado, igual permitimos navegar
      }
    }

    if (item.targetRoute) {
      router.push(normalizeRoute(item.targetRoute) as never);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await markAllNotificationsRead();
      const nowIso = new Date().toISOString();
      setItems((prev) => prev.map((n) => (n.readAt ? n : { ...n, readAt: nowIso })));
      setUnreadCount(0);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudieron marcar como leídas.',
      );
    }
  };

  return (
    <View style={styles.wrapper}>
      <View style={styles.headerRow}>
        <View style={styles.flex1}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.subtitle}>{subtitle}</Text>
        </View>
        {unreadCount > 0 && (
          <View style={styles.unreadPill}>
            <Text style={styles.unreadPillText}>{unreadCount} sin leer</Text>
          </View>
        )}
      </View>

      <View style={styles.actionsRow}>
        <Pressable
          style={styles.secondaryBtn}
          onPress={() => loadNotifications(true)}
          disabled={refreshing}
        >
          <Text style={styles.secondaryBtnText}>
            {refreshing ? 'Actualizando...' : 'Actualizar'}
          </Text>
        </Pressable>

        {unreadCount > 0 && (
          <Pressable style={styles.primaryBtn} onPress={handleMarkAllRead}>
            <Text style={styles.primaryBtnText}>Marcar todas como leídas</Text>
          </Pressable>
        )}
      </View>

      {errorMsg && (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>{errorMsg}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>Cargando avisos...</Text>
        </View>
      ) : items.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyTitle}>Sin avisos pendientes</Text>
          <Text style={styles.muted}>
            Aquí aparecerán las notificaciones relevantes cuando ocurra un evento.
          </Text>
        </View>
      ) : (
        <View style={styles.listGap}>
          {items.map((item) => {
            const isUnread = !item.readAt;
            return (
              <Pressable
                key={item.id}
                style={[styles.card, isUnread && styles.cardUnread]}
                onPress={() => handlePressItem(item)}
              >
                <View style={styles.rowBetween}>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  {isUnread && (
                    <View style={styles.newDot}>
                      <Text style={styles.newDotText}>Nuevo</Text>
                    </View>
                  )}
                </View>

                <Text style={styles.cardMessage}>{item.message}</Text>

                <View style={styles.rowBetween}>
                  <Text style={styles.muted}>{formatDateTime(item.occurredAt)}</Text>
                  {item.targetRoute && (
                    <Text style={styles.linkText}>Ver detalle →</Text>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
    wrapper: { gap: 14 },
    headerRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    flex1: { flex: 1 },
    title: { fontSize: 24, fontWeight: '700', color: colors.primary, marginBottom: 4 },
    subtitle: { fontSize: 13, color: colors.text, opacity: 0.8 },
    unreadPill: {
      backgroundColor: colors.accent,
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderRadius: 10,
    },
    unreadPillText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
    actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    primaryBtn: {
      backgroundColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 10,
    },
    primaryBtnText: { color: colors.onPrimary, fontWeight: '700', fontSize: 13 },
    secondaryBtn: {
      backgroundColor: colors.white,
      borderWidth: 1,
      borderColor: colors.primary,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 10,
    },
    secondaryBtnText: { color: colors.primary, fontWeight: '700', fontSize: 13 },
    errorBox: {
      backgroundColor: colors.error,
      padding: 12,
      borderRadius: 10,
    },
    errorText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
    centerBox: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 10 },
    emptyCard: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 20,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 6,
    },
    emptyTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
    listGap: { gap: 10 },
    card: {
      backgroundColor: colors.white,
      borderRadius: 14,
      padding: 14,
      borderWidth: 1,
      borderColor: colors.secondary,
      gap: 8,
    },
    cardUnread: {
      borderColor: colors.primary,
      borderWidth: 2,
    },
    rowBetween: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 8,
    },
    cardTitle: { fontSize: 15, fontWeight: '700', color: colors.text, flex: 1 },
    cardMessage: { fontSize: 13, color: colors.text, lineHeight: 19 },
    newDot: {
      backgroundColor: colors.primary,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: 8,
    },
    newDotText: { color: colors.onPrimary, fontSize: 11, fontWeight: '700' },
    muted: { fontSize: 12, color: colors.text, opacity: 0.7 },
    linkText: { fontSize: 12, fontWeight: '700', color: colors.primary },
  });