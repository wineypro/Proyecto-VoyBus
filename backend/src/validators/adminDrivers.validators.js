const { z } = require('zod');

// Código de conductor: letras, números y guion (ej. COND-01)
const driverCode = z
  .string()
  .trim()
  .min(1, 'El código del conductor es obligatorio')
  .max(30, 'El código admite hasta 30 caracteres')
  .regex(/^[A-Za-z0-9-]+$/, 'El código solo puede tener letras, números y guion')
  .transform((v) => v.toUpperCase());

const name = z
  .string()
  .trim()
  .min(2, 'El nombre es obligatorio')
  .max(80, 'El nombre admite hasta 80 caracteres');

const email = z.string().trim().toLowerCase().pipe(z.email('El correo no es válido'));

// Teléfono opcional: se guarda solo con dígitos (igual que en el registro público).
const phone = z
  .string()
  .transform((value) => value.replace(/[\s-]/g, '').replace(/^\+/, ''))
  .pipe(z.string().regex(/^[0-9]{8,15}$/, 'El teléfono no es válido'));

// Contraseña inicial: misma regla de ACC-01 (8 a 15 caracteres con mayúscula, minúscula, número y símbolo).
const password = z
  .string()
  .min(8, 'La contraseña debe tener entre 8 y 15 caracteres')
  .max(15, 'La contraseña debe tener entre 8 y 15 caracteres')
  .regex(/[a-z]/, 'La contraseña debe incluir una minúscula')
  .regex(/[A-Z]/, 'La contraseña debe incluir una mayúscula')
  .regex(/[0-9]/, 'La contraseña debe incluir un número')
  .regex(/[^A-Za-z0-9]/, 'La contraseña debe incluir un símbolo');

const driverIdParams = z.object({ id: z.coerce.number().int().positive() });

const createDriverBody = z.object({
  name,
  email,
  phone: phone.optional(),
  driverCode,
  password,
});

// En PATCH, phone vacío ("") significa quitar el teléfono.
const updateDriverBody = z
  .object({
    name: name.optional(),
    email: email.optional(),
    phone: z.union([z.literal('').transform(() => null), phone]).optional(),
    driverCode: driverCode.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, {
    message: 'Debes enviar al menos un campo para editar',
  });

const driverStatusBody = z.object({
  isActive: z.boolean({ message: 'isActive debe ser verdadero o falso' }),
});

module.exports = { driverIdParams, createDriverBody, updateDriverBody, driverStatusBody };