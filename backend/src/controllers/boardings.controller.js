const boardingsService = require('../services/boardings.service');
const { ok } = require('../utils/response');

async function lookup(req, res) {
  const vehicle = await boardingsService.lookupVehicle(req.valid.query.code);
  ok(res, vehicle);
}

async function current(req, res) {
  const boarding = await boardingsService.getCurrentBoarding(req.passenger);
  ok(res, boarding);
}

async function create(req, res) {
  const boarding = await boardingsService.createBoarding(req.passenger, req.valid.body.code);
  ok(res, boarding, {}, 201);
}

async function unlink(req, res) {
  const result = await boardingsService.unlinkCurrentBoarding(req.passenger);
  ok(res, result);
}

module.exports = { lookup, current, create, unlink };