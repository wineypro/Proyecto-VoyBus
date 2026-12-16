const { Router } = require('express');
const controller = require('../controllers/boardings.controller');
const validate = require('../middlewares/validate');
const passengerIdentity = require('../middlewares/passengerIdentity');
const { lookupQuery, createBoardingBody } = require('../validators/boardings.validators');

const router = Router();

// Consulta pública de vehículo por código o QR antes de confirmar (VIA-01)
router.get('/lookup', validate(lookupQuery, 'query'), controller.lookup);

// Acciones de vinculación (soportan pasajero registrado o invitado con x-guest-id)
router.get('/current', passengerIdentity, controller.current);
router.post('/', passengerIdentity, validate(createBoardingBody, 'body'), controller.create);
router.post('/unlink', passengerIdentity, controller.unlink);

module.exports = router;