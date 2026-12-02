const vehiclesService = require('../services/vehicles.service');
const { ok } = require('../utils/response');

async function list(req, res) {
  const vehicles = await vehiclesService.listActiveVehicles(req.valid.query);
  ok(res, vehicles, { total: vehicles.length });
}

async function updateLocation(req, res) {
  const updated = await vehiclesService.updateVehicleLocation(
    req.valid.params.id,
    req.valid.body,
  );
  ok(res, updated);
}

module.exports = { list, updateLocation };