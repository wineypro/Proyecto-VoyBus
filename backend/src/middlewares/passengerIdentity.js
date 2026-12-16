const crypto = require('crypto');
const { Op } = require('sequelize');
const { Session } = require('../models');
const AppError = require('../utils/AppError');

async function passengerIdentity(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
        const session = await Session.findOne({
          where: {
            tokenHash,
            revokedAt: null,
            expiresAt: { [Op.gt]: new Date() },
          },
        });
        if (session) {
          req.passenger = { userId: session.userId, guestId: null };
          return next();
        }
      }
    }

    const guestId = String(req.headers['x-guest-id'] || '').trim();
    if (guestId.length >= 6 && guestId.length <= 80) {
      req.passenger = { userId: null, guestId };
      return next();
    }

    return next(
      new AppError(
        401,
        'PASSENGER_IDENTITY_REQUIRED',
        'Debes iniciar sesión o enviar un identificador de invitado (x-guest-id)',
      ),
    );
  } catch (err) {
    return next(err);
  }
}

module.exports = passengerIdentity;