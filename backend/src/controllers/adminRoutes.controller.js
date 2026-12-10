// Capa de controladores de ADM-01 (recorridos). Sin lógica de negocio.
const service = require('../services/adminRoutes.service');
const { ok } = require('../utils/response');

async function list(req, res) {
  const routes = await service.listRoutes(req.valid.query);
  ok(res, routes, { total: routes.length });
}

async function detail(req, res) {
  ok(res, await service.getRoute(req.valid.params.id));
}

async function create(req, res) {
  ok(res, await service.createRoute(req.valid.body), {}, 201);
}

async function update(req, res) {
  ok(res, await service.updateRoute(req.valid.params.id, req.valid.body));
}

async function replaceStops(req, res) {
  ok(res, await service.replaceRouteStops(req.valid.params.id, req.valid.body.stopIds));
}

module.exports = { list, detail, create, update, replaceStops };