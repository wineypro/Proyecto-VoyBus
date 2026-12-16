const { z } = require('zod');

// Fechas en formato ISO con zona horaria (ej. 2026-12-14T08:00:00.000Z)
const dateTime = z.iso
  .datetime({ offset: true, message: 'La fecha y hora no son válidas' })
  .transform((v) => new Date(v));

const id = z.number({ message: 'Debe ser un número' }).int().positive();

const tripInput = z.object({
  lineRouteId: id,
  startAt: dateTime,
  endAt: dateTime,
});

const trips = z
  .array(tripInput)
  .min(1, 'El turno necesita al menos un viaje')
  .max(30, 'Un turno admite hasta 30 viajes');

const shiftIdParams = z.object({ id: z.coerce.number().int().positive() });

const createShiftBody = z.object({
  driverId: id,
  vehicleId: id,
  startAt: dateTime,
  endAt: dateTime,
  trips,
});

const updateShiftBody = z
  .object({
    driverId: id.optional(),
    vehicleId: id.optional(),
    startAt: dateTime.optional(),
    endAt: dateTime.optional(),
    trips: trips.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'Debes enviar al menos un campo para editar',
  });

const cancelShiftBody = z.object({
  reason: z
    .string({ message: 'Indica el motivo de la cancelación' })
    .trim()
    .min(1, 'Indica el motivo de la cancelación').max(500, 'El motivo admite hasta 500 caracteres'),
});

const listShiftsQuery = z.object({
  from: dateTime.optional(),
  to: dateTime.optional(),
  status: z.enum(['scheduled', 'in_progress', 'completed', 'cancelled']).optional(),
});

const toleranceBody = z.object({
  minutes: z
    .number({ message: 'El margen debe ser un número' })
    .int('El margen debe ser un número entero de minutos')
    .min(0, 'El margen no puede ser negativo')
    .max(120, 'El margen admite hasta 120 minutos'),
});

module.exports = {
  shiftIdParams,
  createShiftBody,
  updateShiftBody,
  cancelShiftBody,
  listShiftsQuery,
  toleranceBody,
};