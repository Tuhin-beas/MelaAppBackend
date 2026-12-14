import { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/AppError';
import { verifyAccessToken } from '../utils/jwt';
import { JwtUserPayload } from '../types/auth.types';

declare global {
  namespace Express {
    interface Request {
      user?: JwtUserPayload;
    }
  }
}

export function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError(
      401,
      'Authorization bearer token is required.',
      'UNAUTHORIZED',
    );
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw new AppError(
      401,
      'Authorization bearer token is empty.',
      'UNAUTHORIZED',
    );
  }

  req.user = verifyAccessToken(token);
  next();
}
