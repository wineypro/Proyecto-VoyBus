const { Router } = require('express');
const { requireAuth, requireRole } = require('../middlewares/auth');
const driverController = require('../controllers/driver.controller');

const router = Router();

const notImplemented = (req, res) =>
  res.status(501).json({
    error: {
      code: 'NOT_IMPLEMENTED',
      message: 'Pendiente de implementar',
    },
  });

router.use(requireAuth, requireRole('conductor'));

// VEH-01: Gestión del viaje y ubicación GPS
router.get('/assignment', driverController.getAssignment);
router.post('/trips', driverController.startTrip);
router.get('/trips/current', driverController.getCurrentTrip);
router.patch('/trips/current/location', driverController.updateCurrentLocation);
router.post('/trips/current/finish', driverController.finishCurrentTrip);

// VEH-02: Recepción de alertas de parada
router.get('/alerts', driverController.getAlerts);

// VEH-03: Turnos, estado del vehículo e incidencias
router.get('/shifts', notImplemented);
router.post('/shifts/:id/start', notImplemented);
router.post('/shifts/:id/finish', notImplemented);
router.patch('/vehicle/status', notImplemented);
router.post('/incidents', notImplemented);
router.patch('/shifts/:id/justification', notImplemented);

module.exports = router;