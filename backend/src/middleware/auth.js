import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../db/pool.js';
import { AppError, asyncHandler } from '../utils/errors.js';

export function signAdminJwt(user) {
  return jwt.sign({ typ: 'admin', org: user.organization_id }, env.JWT_SECRET, {
    subject: user.id,
    expiresIn: env.JWT_EXPIRES_IN,
    audience: 'kb-admin',
  });
}

/**
 * Guards every administrative API.
 * Accepts ONLY a signed admin JWT. An assistant token (ast_...) is not a JWT and is rejected here,
 * so a leaked/embedded assistant token can never reach the dashboard APIs.
 */
export const requireAdmin = asyncHandler(async (req, _res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) throw new AppError(401, 'UNAUTHENTICATED', 'Sign in to continue.');

  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { audience: 'kb-admin' });
  } catch {
    throw new AppError(401, 'INVALID_SESSION', 'Your session is invalid or has expired. Please sign in again.');
  }
  if (payload.typ !== 'admin') throw new AppError(401, 'INVALID_SESSION', 'Invalid session.');

  const { rows } = await query(
    `SELECT u.id, u.email, u.organization_id, o.name AS organization_name
       FROM users u JOIN organizations o ON o.id = u.organization_id
      WHERE u.id = $1 AND u.organization_id = $2`,
    [payload.sub, payload.org],
  );
  if (!rows[0]) throw new AppError(401, 'INVALID_SESSION', 'Account no longer exists.');
  req.admin = rows[0]; // tenant id always comes from here, never from request params/body
  next();
});
