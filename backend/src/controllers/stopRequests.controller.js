const stopRequestsService = require('../services/stopRequests.service');
const { ok } = require('../utils/response');

async function availableStops(req, res) {
  const result = await stopRequestsService.getAvailableStops(req.passenger);
  ok(res, result);
}

async function current(req, res) {
  const result = await stopRequestsService.getCurrentRequest(req.passenger);
  ok(res, result);
}

async function create(req, res) {
  const created = await stopRequestsService.createStopRequest(
    req.passenger,
    req.valid.body.stopId,
  );
  ok(res, created, {}, 201);
}

module.exports = { availableStops, current, create };