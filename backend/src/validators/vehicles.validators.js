const { z } = require('zod');

const listVehiclesQuery = z.object({
  lineId: z.coerce.number().int().positive().optional(),
  lineRouteId: z.coerce.number().int().positive().optional(),
});

const vehicleIdParams = z.object({
  id: z.coerce.number().int().positive(),
});

const updateLocationBody = z.object({
  latitude: z.coerce.number().min(-90).max(90),
  longitude: z.coerce.number().min(-180).max(180),
});

module.exports = { listVehiclesQuery, vehicleIdParams, updateLocationBody };