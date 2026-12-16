// Archivo compartido: cada módulo agrega aquí su línea router.use(...)
const { Router } = require('express');
const { ok } = require('../utils/response');

const router = Router();

router.get('/health', (req, res) => ok(res, { status: 'ok' }));
router.use('/lines', require('./lines.routes'));
router.use('/auth', require('./auth.routes'));
router.use('/stops', require('./stops.routes'));
router.use('/me', require('./me.routes'));
router.use('/vehicles', require('./vehicles.routes'));
router.use('/boardings', require('./boardings.routes'));
router.use('/stop-requests', require('./stopRequests.routes'));
router.use('/admin', require('./admin.routes'));
router.use('/driver', require('./driver.routes'));
router.use('/notifications', require('./notifications.routes'));

module.exports = router;