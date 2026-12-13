// Capa de controladores de ADM-04 (monitoreo). Sin lógica de negocio.
const service = require('../services/adminMonitor.service');
const { ok } = require('../utils/response');

async function list(req, res) {
  const vehicles = await service.listMonitorVehicles();
  ok(res, vehicles, { total: vehicles.length, generatedAt: new Date().toISOString() });
}

async function get(req, res) {
  ok(res, await service.getMonitorVehicle(req.valid.params.id));
}

module.exports = { list, get };