const { z } = require('zod');

const createStopRequestBody = z.object({
  stopId: z.coerce.number().int().positive('Debes seleccionar un paradero válido'),
});

module.exports = { createStopRequestBody };