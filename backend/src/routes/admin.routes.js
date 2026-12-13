const { Router } = require('express');
const { requireAuth, requireRole } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { lineIdParams } = require('../validators/lines.validators');
const {
  createLineBody,
  updateLineBody,
  lineStatusBody,
} = require('../validators/adminLines.validators');
const linesController = require('../controllers/adminLines.controller');
const { stopIdParams } = require('../validators/stops.validators');
const {
  createStopBody,
  updateStopBody,
  stopStatusBody,
} = require('../validators/adminStops.validators');
const stopsController = require('../controllers/adminStops.controller');
const {
  routeIdParams,
  listRoutesQuery,
  createRouteBody,
  updateRouteBody,
  routeStopsBody,
} = require('../validators/adminRoutes.validators');
const routesController = require('../controllers/adminRoutes.controller');

const {
  driverIdParams,
  createDriverBody,
  updateDriverBody,
  driverStatusBody,
} = require('../validators/adminDrivers.validators');
const driversController = require('../controllers/adminDrivers.controller');

const {
  vehicleIdParams,
  createVehicleBody,
  updateVehicleBody,
  vehicleStatusBody,
} = require('../validators/adminVehicles.validators');
const vehiclesController = require('../controllers/adminVehicles.controller');

const router = Router();

const notImplemented = (req, res) =>
  res.status(501).json({
    error: {
      code: 'NOT_IMPLEMENTED',
      message: 'Pendiente de implementar',
    },
  });

router.use(requireAuth, requireRole('administrador'));

// ADM-01: Líneas, recorridos y paraderos
router.get('/lines', linesController.list);
router.post('/lines', validate(createLineBody, 'body'), linesController.create);
router.patch(
  '/lines/:id',
  validate(lineIdParams, 'params'),
  validate(updateLineBody, 'body'),
  linesController.update,
);
router.patch(
  '/lines/:id/status',
  validate(lineIdParams, 'params'),
  validate(lineStatusBody, 'body'),
  linesController.setStatus,
);

router.get('/routes', validate(listRoutesQuery, 'query'), routesController.list);
router.post('/routes', validate(createRouteBody, 'body'), routesController.create);
router.get('/routes/:id', validate(routeIdParams, 'params'), routesController.detail);
router.patch(
  '/routes/:id',
  validate(routeIdParams, 'params'),
  validate(updateRouteBody, 'body'),
  routesController.update,
);
router.put(
  '/routes/:id/stops',
  validate(routeIdParams, 'params'),
  validate(routeStopsBody, 'body'),
  routesController.replaceStops,
);

router.get('/stops', stopsController.list);
router.post('/stops', validate(createStopBody, 'body'), stopsController.create);
router.patch(
  '/stops/:id',
  validate(stopIdParams, 'params'),
  validate(updateStopBody, 'body'),
  stopsController.update,
);
router.patch(
  '/stops/:id/status',
  validate(stopIdParams, 'params'),
  validate(stopStatusBody, 'body'),
  stopsController.setStatus,
);

// ADM-02: Conductores y vehículos
router.get('/drivers', driversController.list);
router.post('/drivers', validate(createDriverBody, 'body'), driversController.create);
router.patch(
  '/drivers/:id',
  validate(driverIdParams, 'params'),
  validate(updateDriverBody, 'body'),
  driversController.update,
);
router.patch(
  '/drivers/:id/status',
  validate(driverIdParams, 'params'),
  validate(driverStatusBody, 'body'),
  driversController.setStatus,
);

router.get('/vehicles', vehiclesController.list);
router.post('/vehicles', validate(createVehicleBody, 'body'), vehiclesController.create);
router.patch(
  '/vehicles/:id',
  validate(vehicleIdParams, 'params'),
  validate(updateVehicleBody, 'body'),
  vehiclesController.update,
);
router.patch(
  '/vehicles/:id/status',
  validate(vehicleIdParams, 'params'),
  validate(vehicleStatusBody, 'body'),
  vehiclesController.setStatus,
);
router.get('/vehicles/:id/incidents', validate(vehicleIdParams, 'params'), vehiclesController.incidents);
router.get(
  '/vehicles/:id/status-history',
  validate(vehicleIdParams, 'params'),
  vehiclesController.statusHistory,
);

// ADM-03: Turnos y tolerancia de atrasos
router.get('/shifts', notImplemented);
router.post('/shifts', notImplemented);
router.patch('/shifts/:id', notImplemented);
router.get('/settings/tolerance', notImplemented);
router.patch('/settings/tolerance', notImplemented);

// ADM-04: Monitoreo
router.get('/monitor/vehicles', notImplemented);
router.get('/monitor/vehicles/:id', notImplemented);

module.exports = router;