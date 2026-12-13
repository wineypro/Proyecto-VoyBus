import { ApiError } from '@/api/client';

// Convierte un error del backend en mensajes por campo.
// Sirve para errores de validación (details = lista) y para los de negocio
// que indican el campo (details = { field }), como un código repetido.
export function mapApiError<F extends string>(
  err: unknown,
  known: readonly F[],
  fallback: string,
): { fields: Partial<Record<F, string>>; general: string | null } {
  if (!(err instanceof ApiError)) return { fields: {}, general: fallback };

  const fields: Partial<Record<F, string>> = {};
  const details = err.details as unknown;

  if (Array.isArray(details)) {
    for (const issue of details as { path?: unknown[]; message?: string }[]) {
      const key = issue.path?.[0];
      if (typeof key === 'string' && (known as readonly string[]).includes(key) && !fields[key as F]) {
        fields[key as F] = issue.message ?? 'Valor inválido';
      }
    }
  } else if (details && typeof details === 'object') {
    const field = (details as { field?: unknown }).field;
    if (typeof field === 'string' && (known as readonly string[]).includes(field)) {
      fields[field as F] = err.message;
    }
  }
  return { fields, general: Object.keys(fields).length > 0 ? null : err.message };
}