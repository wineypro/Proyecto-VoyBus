const { z } = require('zod');

// Código de línea: letras, números y guion, sin espacios (ej. L1, L10, EXP-1)
const code = z
  .string()
  .trim()
  .min(1, 'El código es obligatorio')
  .max(10, 'El código admite hasta 10 caracteres')
  .regex(/^[A-Za-z0-9-]+$/, 'El código solo puede tener letras, números y guion')
  .transform((v) => v.toUpperCase());

const name = z
  .string()
  .trim()
  .min(1, 'El nombre es obligatorio')
  .max(100, 'El nombre admite hasta 100 caracteres');

// Color en formato #RRGGBB
const color = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, 'El color debe tener el formato #RRGGBB')
  .transform((v) => v.toUpperCase());

const place = z.string().trim().max(100, 'Admite hasta 100 caracteres');

const serviceStatus = z.enum(['active', 'suspended'], {
  message: 'El estado debe ser active o suspended',
});

const createLineBody = z.object({
  code,
  name,
  color,
  origin: place.default(''),
  destination: place.default(''),
  status: serviceStatus.default('active'),
});

const updateLineBody = z
  .object({
    code: code.optional(),
    name: name.optional(),
    color: color.optional(),
    origin: place.optional(),
    destination: place.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'Debes enviar al menos un campo para editar',
  });

// Estado del servicio (active/suspended) y/o habilitación (isActive)
const lineStatusBody = z
  .object({
    status: serviceStatus.optional(),
    isActive: z.boolean({ message: 'isActive debe ser verdadero o falso' }).optional(),
  })
  .refine((body) => body.status !== undefined || body.isActive !== undefined, {
    message: 'Debes enviar status o isActive',
  });

module.exports = { createLineBody, updateLineBody, lineStatusBody };