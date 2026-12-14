const { Router } = require('express');
const { requireAuth, requireRole } = require('../middlewares/auth');
const driverController = require('../controllers/driver.controller');

const router = Router();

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
router.get('/shifts', driverController.listShifts);
router.post('/shifts/:id/start', driverController.startShift);
router.post('/shifts/:id/finish', driverController.finishShift);
router.patch('/vehicle/status', driverController.updateVehicleStatus);
router.post('/incidents', driverController.createIncident);
router.patch('/shifts/:id/justification', driverController.updateShiftJustification);

module.exports = router;