import jwt, { SignOptions } from 'jsonwebtoken';
import { env } from '../config/env';
import { JwtUserPayload } from '../types/auth.types';

export function signAccessToken(payload: JwtUserPayload): string {
  const options: SignOptions = {
    expiresIn: env.jwtExpiresIn as SignOptions['expiresIn'],
  };
  return jwt.sign(payload, env.jwtSecret, options);
}

export function verifyAccessToken(token: string): JwtUserPayload {
  const decoded = jwt.verify(token, env.jwtSecret);
  if (typeof decoded === 'string' || !decoded.sub) {
    throw new Error('Invalid token payload');
  }
  return decoded as JwtUserPayload;
}
