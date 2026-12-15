import { request } from './client';

export type NotificationItem = {
  id: number;
  type: string;
  title: string;
  message: string;
  relatedType: string | null;
  relatedId: number | null;
  targetRoute: string | null;
  readAt: string | null;
  occurredAt: string;
};

export type NotificationsResponse = {
  role: 'pasajero' | 'conductor' | 'administrador';
  unreadCount: number;
  items: NotificationItem[];
};

export async function getNotifications() {
  return request<NotificationsResponse>('/notifications');
}

export async function markNotificationRead(id: number) {
  return request<{ id: number; readAt: string }>(`/notifications/${id}/read`, {
    method: 'PATCH',
  });
}

export async function markAllNotificationsRead() {
  return request<{ updated: number }>('/notifications/read-all', {
    method: 'PATCH',
  });
}