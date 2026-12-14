// Capa de controladores de ADM-03 (turnos y tolerancia). Sin lógica de negocio.
const service = require('../services/adminShifts.service');
const { ok } = require('../utils/response');

async function list(req, res) {
  const shifts = await service.listShifts(req.valid.query);
  ok(res, shifts, { total: shifts.length });
}

async function get(req, res) {
  ok(res, await service.getShift(req.valid.params.id));
}

async function create(req, res) {
  ok(res, await service.createShift(req.valid.body), {}, 201);
}

async function update(req, res) {
  ok(res, await service.updateShift(req.valid.params.id, req.valid.body));
}

async function cancel(req, res) {
  ok(res, await service.cancelShift(req.valid.params.id, req.valid.body));
}

async function getTolerance(req, res) {
  ok(res, await service.getTolerance());
}

async function setTolerance(req, res) {
  ok(res, await service.setTolerance(req.valid.body));
}

module.exports = { list, get, create, update, cancel, getTolerance, setTolerance };