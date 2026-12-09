const { z } = require('zod');

// Código de paradero: letras, números y guion, sin espacios (ej. P01, P11)
const code = z
  .string()
  .trim()
  .min(1, 'El código es obligatorio')
  .max(15, 'El código admite hasta 15 caracteres')
  .regex(/^[A-Za-z0-9-]+$/, 'El código solo puede tener letras, números y guion')
  .transform((v) => v.toUpperCase());

const name = z
  .string()
  .trim()
  .min(1, 'El nombre es obligatorio')
  .max(120, 'El nombre admite hasta 120 caracteres');

const latitude = z
  .number({ message: 'La latitud debe ser un número' })
  .min(-90, 'La latitud debe estar entre -90 y 90')
  .max(90, 'La latitud debe estar entre -90 y 90');

const longitude = z
  .number({ message: 'La longitud debe ser un número' })
  .min(-180, 'La longitud debe estar entre -180 y 180')
  .max(180, 'La longitud debe estar entre -180 y 180');

const createStopBody = z.object({ code, name, latitude, longitude });

const updateStopBody = z
  .object({
    code: code.optional(),
    name: name.optional(),
    latitude: latitude.optional(),
    longitude: longitude.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'Debes enviar al menos un campo para editar',
  });

const stopStatusBody = z.object({
  isActive: z.boolean({ message: 'isActive debe ser verdadero o falso' }),
});

module.exports = { createStopBody, updateStopBody, stopStatusBody };