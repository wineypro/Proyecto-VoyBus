const { z } = require('zod');

// Estados operativos de un vehículo (ERS, ADM-02)
const OPERATIONAL_STATUSES = [
  'operativo',
  'operativo con observaciones',
  'en mantenimiento',
  'fuera de servicio',
];

const code = z
  .string()
  .trim()
  .min(1, 'El código es obligatorio')
  .max(20, 'El código admite hasta 20 caracteres')
  .regex(/^[A-Za-z0-9-]+$/, 'El código solo puede tener letras, números y guion')
  .transform((v) => v.toUpperCase());

const plate = z
  .string()
  .trim()
  .min(1, 'La patente es obligatoria')
  .max(15, 'La patente admite hasta 15 caracteres')
  .regex(/^[A-Za-z0-9-]+$/, 'La patente solo puede tener letras, números y guion')
  .transform((v) => v.toUpperCase());

const capacity = z
  .number({ message: 'La capacidad debe ser un número' })
  .int('La capacidad debe ser un número entero')
  .min(1, 'La capacidad debe ser al menos 1')
  .max(200, 'La capacidad admite hasta 200 pasajeros');

const id = z.number().int().positive();

const operationalStatus = z.enum(OPERATIONAL_STATUSES, {
  message: `El estado debe ser uno de: ${OPERATIONAL_STATUSES.join(', ')}`,
});

const vehicleIdParams = z.object({ id: z.coerce.number().int().positive() });

const createVehicleBody = z.object({
  code,
  plate,
  capacity,
  lineId: id,
  lineRouteId: id,
});

const updateVehicleBody = z
  .object({
    code: code.optional(),
    plate: plate.optional(),
    capacity: capacity.optional(),
    lineId: id.optional(),
    lineRouteId: id.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'Debes enviar al menos un campo para editar',
  })
  .refine((body) => (body.lineId === undefined) === (body.lineRouteId === undefined), {
    path: ['lineRouteId'],
    message: 'Para cambiar la línea debes indicar también el recorrido',
  });

// El motivo es obligatorio salvo al volver a "operativo".
const vehicleStatusBody = z
  .object({
    status: operationalStatus,
    reason: z.string().trim().max(500, 'El motivo admite hasta 500 caracteres').optional(),
  })
  .refine((body) => body.status === 'operativo' || (body.reason && body.reason.length > 0), {
    path: ['reason'],
    message: 'Indica el motivo del cambio de estado',
  });

module.exports = {
  OPERATIONAL_STATUSES,
  vehicleIdParams,
  createVehicleBody,
  updateVehicleBody,
  vehicleStatusBody,
};