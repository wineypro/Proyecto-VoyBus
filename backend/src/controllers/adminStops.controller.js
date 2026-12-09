// Capa de controladores de ADM-01 (paraderos). Sin lógica de negocio.
const service = require('../services/adminStops.service');
const { ok } = require('../utils/response');

async function list(req, res) {
  const stops = await service.listStops();
  ok(res, stops, { total: stops.length });
}

async function create(req, res) {
  const stop = await service.createStop(req.valid.body);
  ok(res, stop, {}, 201);
}

async function update(req, res) {
  const stop = await service.updateStop(req.valid.params.id, req.valid.body);
  ok(res, stop);
}

async function setStatus(req, res) {
  const stop = await service.setStopStatus(req.valid.params.id, req.valid.body);
  ok(res, stop);
}

module.exports = { list, create, update, setStatus };