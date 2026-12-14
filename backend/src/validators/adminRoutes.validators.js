const { z } = require('zod');

// Días de funcionamiento disponibles (se muestran tal cual al pasajero)
const OPERATING_DAYS = [
  'Lunes a Domingo',
  'Lunes a Sábado',
  'Lunes a Viernes',
  'Sábado y Domingo',
];

const direction = z
  .string()
  .trim()
  .min(1, 'El sentido es obligatorio')
  .max(60, 'El sentido admite hasta 60 caracteres');

const operatingDays = z.enum(OPERATING_DAYS, {
  message: `Los días deben ser uno de: ${OPERATING_DAYS.join(', ')}`,
});

// Horario "HH:MM - HH:MM", con el inicio anterior al término
const schedule = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d\s*-\s*([01]\d|2[0-3]):[0-5]\d$/, 'El horario debe tener el formato HH:MM - HH:MM')
  .transform((v) => v.replace(/\s*-\s*/, ' - '))
  .refine((v) => {
    const [start, end] = v.split(' - ');
    return start < end;
  }, 'La hora de inicio debe ser anterior a la de término');

const stopIds = z
  .array(z.number().int().positive(), { message: 'stopIds debe ser una lista de ids de paraderos' })
  .min(2, 'Un recorrido necesita al menos 2 paraderos (inicio y término)')
  .max(40, 'Un recorrido admite hasta 40 paraderos')
  .refine((ids) => new Set(ids).size === ids.length, 'No se puede repetir un paradero en el mismo recorrido');

const routeIdParams = z.object({ id: z.coerce.number().int().positive() });

const listRoutesQuery = z.object({
  lineId: z.coerce.number().int().positive().optional(),
});

const createRouteBody = z.object({
  lineId: z.number({ message: 'lineId debe ser un número' }).int().positive(),
  direction,
  operatingDays,
  schedule,
  stopIds,
});

const updateRouteBody = z
  .object({
    direction: direction.optional(),
    operatingDays: operatingDays.optional(),
    schedule: schedule.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'Debes enviar al menos un campo para editar',
  });

const routeStopsBody = z.object({ stopIds });

module.exports = {
  OPERATING_DAYS,
  routeIdParams,
  listRoutesQuery,
  createRouteBody,
  updateRouteBody,
  routeStopsBody,
};