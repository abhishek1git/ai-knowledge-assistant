import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { query, withTransaction } from '../db/pool.js';
import { AppError } from '../utils/errors.js';
import { signAdminJwt } from '../middleware/auth.js';

const DUMMY_HASH = bcrypt.hashSync('timing-equalizer', 12);

export const generateAssistantToken = () => `ast_${crypto.randomBytes(24).toString('base64url')}`;

export async function register({ organizationName, email, password }) {
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    return await withTransaction(async (c) => {
      const org = (await c.query(
        'INSERT INTO organizations (name, assistant_token) VALUES ($1, $2) RETURNING id, name',
        [organizationName.trim(), generateAssistantToken()],
      )).rows[0];
      const user = (await c.query(
        'INSERT INTO users (organization_id, email, password_hash) VALUES ($1, $2, $3) RETURNING id, email, organization_id',
        [org.id, email.trim().toLowerCase(), passwordHash],
      )).rows[0];
      return { token: signAdminJwt(user), organization: org, user: { id: user.id, email: user.email } };
    });
  } catch (err) {
    if (err.code === '23505') throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists. Sign in instead.');
    throw err;
  }
}

export async function login({ email, password }) {
  const { rows } = await query(
    `SELECT u.id, u.email, u.password_hash, u.organization_id, o.name AS organization_name
       FROM users u JOIN organizations o ON o.id = u.organization_id WHERE lower(u.email) = lower($1)`,
    [email.trim()],
  );
  const user = rows[0];
  // Compare against a dummy hash when the user is missing so timing does not reveal which emails exist.
  const hash = user?.password_hash ?? DUMMY_HASH;
  const ok = await bcrypt.compare(password, hash);
  if (!user || !ok) throw new AppError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  return {
    token: signAdminJwt(user),
    organization: { id: user.organization_id, name: user.organization_name },
    user: { id: user.id, email: user.email },
  };
}
