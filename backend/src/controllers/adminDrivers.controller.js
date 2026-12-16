// Capa de controladores de ADM-02 (conductores). Sin lógica de negocio.
const service = require('../services/adminDrivers.service');
const { ok } = require('../utils/response');

async function list(req, res) {
  const drivers = await service.listDrivers();
  ok(res, drivers, { total: drivers.length });
}

async function create(req, res) {
  const driver = await service.createDriver(req.valid.body);
  ok(res, driver, {}, 201);
}

async function update(req, res) {
  const driver = await service.updateDriver(req.valid.params.id, req.valid.body);
  ok(res, driver);
}

async function setStatus(req, res) {
  const driver = await service.setDriverStatus(req.valid.params.id, req.valid.body);
  ok(res, driver);
}

module.exports = { list, create, update, setStatus };