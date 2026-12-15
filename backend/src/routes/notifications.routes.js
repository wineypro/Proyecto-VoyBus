const { Router } = require('express');
const passengerIdentity = require('../middlewares/passengerIdentity');
const controller = require('../controllers/notifications.controller');

const router = Router();

// Soporta pasajero (registrado o invitado), conductor y administrador (NTF-01, NTF-02, NTF-03)
router.get('/', passengerIdentity, controller.list);
router.patch('/read-all', passengerIdentity, controller.markAllRead);
router.patch('/:id/read', passengerIdentity, controller.markRead);

module.exports = router;