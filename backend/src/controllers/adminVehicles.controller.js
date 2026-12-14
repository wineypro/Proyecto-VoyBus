// Capa de controladores de ADM-02 (vehículos). Sin lógica de negocio.
const service = require('../services/adminVehicles.service');
const { ok } = require('../utils/response');

async function list(req, res) {
  const vehicles = await service.listVehicles();
  ok(res, vehicles, { total: vehicles.length });
}

async function create(req, res) {
  ok(res, await service.createVehicle(req.valid.body), {}, 201);
}

async function update(req, res) {
  ok(res, await service.updateVehicle(req.valid.params.id, req.valid.body));
}

async function setStatus(req, res) {
  ok(res, await service.setVehicleStatus(req.valid.params.id, req.valid.body, req.auth.user.id));
}

async function incidents(req, res) {
  const items = await service.listIncidents(req.valid.params.id);
  ok(res, items, { total: items.length });
}

async function statusHistory(req, res) {
  const items = await service.listStatusHistory(req.valid.params.id);
  ok(res, items, { total: items.length });
}

module.exports = { list, create, update, setStatus, incidents, statusHistory };