const { Router } = require('express');
const controller = require('../controllers/stopRequests.controller');
const validate = require('../middlewares/validate');
const passengerIdentity = require('../middlewares/passengerIdentity');
const { createStopRequestBody } = require('../validators/stopRequests.validators');

const router = Router();

// Paraderos disponibles y solicitud de parada del viaje activo (VIA-02)
router.get('/available-stops', passengerIdentity, controller.availableStops);
router.get('/current', passengerIdentity, controller.current);
router.post('/', passengerIdentity, validate(createStopRequestBody, 'body'), controller.create);

module.exports = router;