// Cliente de API para el módulo de Administración (ADM-01 a ADM-04).
// Una función por endpoint. Las pantallas llaman a estas, nunca a fetch directamente.
import { request } from './client';

// ---------- ADM-01: líneas ----------

export type ServiceStatus = 'active' | 'suspended';

export type AdminLine = {
  id: number;
  code: string;
  name: string;
  color: string;
  status: ServiceStatus;
  origin: string;
  destination: string;
  isActive: boolean;
  routesCount: number;
  updatedAt: string;
};

export type AdminLineInput = {
  code: string;
  name: string;
  color: string;
  origin?: string;
  destination?: string;
  status?: ServiceStatus;
};

export type AdminLineStatusInput = {
  status?: ServiceStatus;
  isActive?: boolean;
};

export const getAdminLines = () => request<AdminLine[]>('/admin/lines');

export const createAdminLine = (input: AdminLineInput) =>
  request<AdminLine>('/admin/lines', { method: 'POST', body: input });

export const updateAdminLine = (id: number, input: Partial<Omit<AdminLineInput, 'status'>>) =>
  request<AdminLine>(`/admin/lines/${id}`, { method: 'PATCH', body: input });

export const setAdminLineStatus = (id: number, input: AdminLineStatusInput) =>
  request<AdminLine>(`/admin/lines/${id}/status`, { method: 'PATCH', body: input });