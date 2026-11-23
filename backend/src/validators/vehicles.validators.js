const { z } = require('zod');

const listVehiclesQuery = z.object({
  lineId: z.coerce.number().int().positive().optional(),
  lineRouteId: z.coerce.number().int().positive().optional(),
});

module.exports = { listVehiclesQuery };