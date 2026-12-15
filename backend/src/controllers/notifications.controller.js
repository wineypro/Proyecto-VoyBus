const notificationsService = require('../services/notifications.service');
const { ok } = require('../utils/response');

async function list(req, res, next) {
  try {
    const data = await notificationsService.listNotifications(req.passenger);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function markRead(req, res, next) {
  try {
    const data = await notificationsService.markAsRead(req.passenger, req.params.id);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

async function markAllRead(req, res, next) {
  try {
    const data = await notificationsService.markAllAsRead(req.passenger);
    return ok(res, data);
  } catch (err) {
    return next(err);
  }
}

module.exports = { list, markRead, markAllRead };