const vehiclesService = require('../services/vehicles.service');
const { ok } = require('../utils/response');

async function list(req, res) {
  const vehicles = await vehiclesService.listActiveVehicles(req.valid.query);
  ok(res, vehicles, { total: vehicles.length });
}

module.exports = { list };