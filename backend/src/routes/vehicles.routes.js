const { Router } = require('express');
const controller = require('../controllers/vehicles.controller');
const validate = require('../middlewares/validate');
const {
  listVehiclesQuery,
  vehicleIdParams,
  updateLocationBody,
} = require('../validators/vehicles.validators');

const router = Router();

// Consulta pública de vehículos en circulación (RED-03)
router.get('/', validate(listVehiclesQuery, 'query'), controller.list);

// Actualización de coordenadas GPS (base para VEH-01 y pruebas de RED-03)
router.patch(
  '/:id/location',
  validate(vehicleIdParams, 'params'),
  validate(updateLocationBody, 'body'),
  controller.updateLocation,
);

module.exports = router;