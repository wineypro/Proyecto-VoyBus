// Capa de controladores de ADM-01 (líneas). Sin lógica de negocio.
const service = require('../services/adminLines.service');
const { ok } = require('../utils/response');

async function list(req, res) {
  const lines = await service.listLines();
  ok(res, lines, { total: lines.length });
}

async function create(req, res) {
  const line = await service.createLine(req.valid.body);
  ok(res, line, {}, 201);
}

async function update(req, res) {
  const line = await service.updateLine(req.valid.params.id, req.valid.body);
  ok(res, line);
}

async function setStatus(req, res) {
  const line = await service.setLineStatus(req.valid.params.id, req.valid.body);
  ok(res, line);
}

module.exports = { list, create, update, setStatus };