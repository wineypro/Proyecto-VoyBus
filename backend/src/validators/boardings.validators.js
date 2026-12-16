const { z } = require('zod');

const lookupQuery = z.object({
  code: z.string().trim().min(2, 'Ingresa el código del vehículo').max(60),
});

const createBoardingBody = z.object({
  code: z.string().trim().min(2, 'Ingresa el código del vehículo').max(60),
});

module.exports = { lookupQuery, createBoardingBody };