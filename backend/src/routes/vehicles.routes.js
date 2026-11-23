const { Router } = require('express');
const controller = require('../controllers/vehicles.controller');
const validate = require('../middlewares/validate');
const { listVehiclesQuery } = require('../validators/vehicles.validators');

const router = Router();

// Consulta pública de vehículos en circulación (RED-03)
router.get('/', validate(listVehiclesQuery, 'query'), controller.list);

module.exports = router;