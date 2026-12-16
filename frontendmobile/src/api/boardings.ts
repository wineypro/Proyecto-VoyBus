import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { request } from './client';

export type BoardingVehicle = {
  id: number;
  code: string;
  plate: string;
  status: string;
  latitude: number;
  longitude: number;
  lastReportedAt: string;
  line: {
    id: number;
    code: string;
    name: string;
    color: string;
    status: string;
  } | null;
  route: {
    id: number;
    direction: string;
    origin: string;
    destination: string;
  } | null;
};

export type ActiveBoarding = {
  id: number;
  status: 'active' | 'ended';
  linkedAt: string;
  unlinkedAt: string | null;
  vehicle: BoardingVehicle;
};

const GUEST_KEY = 'voybus_guest_id';
let memoryGuestId: string | null = null;

function generateGuestId() {
  return `guest-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

async function getGuestId(): Promise<string> {
  if (memoryGuestId) return memoryGuestId;

  try {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const saved = window.localStorage.getItem(GUEST_KEY);
      if (saved) {
        memoryGuestId = saved;
        return saved;
      }
      const created = generateGuestId();
      window.localStorage.setItem(GUEST_KEY, created);
      memoryGuestId = created;
      return created;
    }

    const saved = await SecureStore.getItemAsync(GUEST_KEY);
    if (saved) {
      memoryGuestId = saved;
      return saved;
    }
    const created = generateGuestId();
    await SecureStore.setItemAsync(GUEST_KEY, created);
    memoryGuestId = created;
    return created;
  } catch {
    memoryGuestId = generateGuestId();
    return memoryGuestId;
  }
}

export async function guestHeaders() {
  const guestId = await getGuestId();
  return { 'x-guest-id': guestId };
}

export function lookupVehicleByCode(code: string) {
  const params = new URLSearchParams({ code: code.trim() });
  return request<BoardingVehicle>(`/boardings/lookup?${params.toString()}`);
}

export async function getCurrentBoarding() {
  return request<ActiveBoarding | null>('/boardings/current', {
    headers: await guestHeaders(),
  });
}

export async function createBoarding(code: string) {
  return request<ActiveBoarding>('/boardings', {
    method: 'POST',
    headers: await guestHeaders(),
    body: JSON.stringify({ code: code.trim() }),
  });
}

export async function unlinkCurrentBoarding() {
  return request<{ id: number; status: 'ended'; unlinkedAt: string }>('/boardings/unlink', {
    method: 'POST',
    headers: await guestHeaders(),
  });
}