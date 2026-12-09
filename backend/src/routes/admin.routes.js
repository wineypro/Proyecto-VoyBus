const { Router } = require('express');
const { requireAuth, requireRole } = require('../middlewares/auth');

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
router.get('/lines', notImplemented);
router.post('/lines', notImplemented);
router.patch('/lines/:id', notImplemented);
router.patch('/lines/:id/status', notImplemented);

router.get('/routes', notImplemented);
router.post('/routes', notImplemented);
router.patch('/routes/:id', notImplemented);
router.put('/routes/:id/stops', notImplemented);

router.get('/stops', notImplemented);
router.post('/stops', notImplemented);
router.patch('/stops/:id', notImplemented);

// ADM-02: Conductores y vehículos
router.get('/drivers', notImplemented);
router.post('/drivers', notImplemented);
router.patch('/drivers/:id', notImplemented);

router.get('/vehicles', notImplemented);
router.post('/vehicles', notImplemented);
router.patch('/vehicles/:id', notImplemented);
router.patch('/vehicles/:id/status', notImplemented);
router.get('/vehicles/:id/incidents', notImplemented);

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