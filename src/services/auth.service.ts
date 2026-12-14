import bcrypt from 'bcryptjs';
import { User, UserRole } from '@prisma/client';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import {
  AuthenticatedUserResponse,
  LoginRequestDto,
  LoginResponseDto,
} from '../types/auth.types';
import { AppError } from '../utils/AppError';
import { signAccessToken } from '../utils/jwt';

const ROLE_DISPLAY_LABELS: Record<UserRole, string> = {
  ARTISAN_SHOP_OWNER: 'Artisan / Shop Owner',
  TAGGED_VOLUNTEER: 'Tagged Volunteer',
  FIELD_SUPERVISOR_AUDITOR: 'Mela Field Supervisor / Auditor',
  ASSISTANT_BILLING_OPERATOR: 'Assistant Billing Operator',
};

const ROLE_ALIAS_MAP: Record<string, UserRole> = {
  'artisan / shop owner': UserRole.ARTISAN_SHOP_OWNER,
  artisan_shop_owner: UserRole.ARTISAN_SHOP_OWNER,
  'tagged volunteer': UserRole.TAGGED_VOLUNTEER,
  tagged_volunteer: UserRole.TAGGED_VOLUNTEER,
  'mela field supervisor / auditor': UserRole.FIELD_SUPERVISOR_AUDITOR,
  field_supervisor_auditor: UserRole.FIELD_SUPERVISOR_AUDITOR,
  'assistant billing operator': UserRole.ASSISTANT_BILLING_OPERATOR,
  assistant_billing_operator: UserRole.ASSISTANT_BILLING_OPERATOR,
};

function normalizeRoleInput(rawRole: string): UserRole | null {
  const baseLabel = rawRole.split(' (')[0].trim().toLowerCase();
  return ROLE_ALIAS_MAP[baseLabel] ?? null;
}

function normalizeMelaName(rawMela?: string): string | undefined {
  if (!rawMela) {
    return undefined;
  }
  const cleaned = rawMela.split(' - ')[0].trim();
  return cleaned || undefined;
}

function toUserResponse(
  user: User,
  selectedMelaName?: string,
): AuthenticatedUserResponse {
  return {
    id: user.id,
    mobileNumber: user.mobileNumber,
    userCode: user.userCode,
    fullName: user.fullName,
    artisanName: user.fullName,
    role: ROLE_DISPLAY_LABELS[user.role],
    roleCode: user.role,
    shopId: user.shopId,
    stallNo: user.stallNo,
    shgName: user.shgName,
    melaName: selectedMelaName || user.assignedMela,
    assignedMela: user.assignedMela,
    lastLoginAt: user.lastLoginAt,
  };
}

export async function loginUser(
  payload: LoginRequestDto,
): Promise<LoginResponseDto> {
  const identifier = (payload.mobileNumber ?? payload.userId ?? '').trim();
  const secret = (payload.pin ?? payload.password ?? '').trim();

  if (!identifier) {
    throw new AppError(
      400,
      'Mobile No. / User ID is required.',
      'VALIDATION_ERROR',
    );
  }

  if (!secret) {
    throw new AppError(
      400,
      'PIN / Password is required.',
      'VALIDATION_ERROR',
    );
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ mobileNumber: identifier }, { userCode: identifier }],
    },
  });

  if (!user) {
    throw new AppError(
      401,
      'Invalid Mobile No. / User ID or PIN.',
      'INVALID_CREDENTIALS',
    );
  }

  if (!user.isActive) {
    throw new AppError(
      403,
      'Your account is inactive. Please contact the Mela administrator.',
      'ACCOUNT_INACTIVE',
    );
  }

  const isValidPin = await bcrypt.compare(secret, user.pinHash);
  if (!isValidPin) {
    throw new AppError(
      401,
      'Invalid Mobile No. / User ID or PIN.',
      'INVALID_CREDENTIALS',
    );
  }

  if (payload.role && payload.role.trim()) {
    const requestedRole = normalizeRoleInput(payload.role);
    if (!requestedRole) {
      throw new AppError(
        400,
        'Unrecognized login role selected.',
        'INVALID_ROLE',
      );
    }
    if (requestedRole !== user.role) {
      throw new AppError(
        403,
        `Account is registered as ${ROLE_DISPLAY_LABELS[user.role]}, not ${ROLE_DISPLAY_LABELS[requestedRole]}.`,
        'ROLE_MISMATCH',
      );
    }
  }

  const updatedUser = await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const accessToken = signAccessToken({
    sub: updatedUser.id,
    mobileNumber: updatedUser.mobileNumber,
    role: updatedUser.role,
    shopId: updatedUser.shopId,
  });

  return {
    accessToken,
    tokenType: 'Bearer',
    expiresIn: env.jwtExpiresIn,
    user: toUserResponse(updatedUser, normalizeMelaName(payload.melaName)),
  };
}

export async function getAuthenticatedUser(
  userId: string,
): Promise<AuthenticatedUserResponse> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    throw new AppError(404, 'Authenticated user not found.', 'USER_NOT_FOUND');
  }

  if (!user.isActive) {
    throw new AppError(403, 'User account is inactive.', 'ACCOUNT_INACTIVE');
  }

  return toUserResponse(user);
}
