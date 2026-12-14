import { Request, Response } from 'express';
import { getAuthenticatedUser, loginUser } from '../services/auth.service';
import { LoginRequestDto } from '../types/auth.types';
import { AppError } from '../utils/AppError';
import { asyncHandler } from '../utils/asyncHandler';

export const login = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const body = (req.body ?? {}) as LoginRequestDto;
    const result = await loginUser(body);

    res.status(200).json({
      success: true,
      message: 'Login successful',
      data: result,
    });
  },
);

export const getCurrentUser = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    if (!req.user?.sub) {
      throw new AppError(401, 'Authentication required.', 'UNAUTHORIZED');
    }

    const user = await getAuthenticatedUser(req.user.sub);

    res.status(200).json({
      success: true,
      data: { user },
    });
  },
);
