import { UserRole } from '@prisma/client';

export interface JwtUserPayload {
  sub: string;
  mobileNumber: string;
  role: UserRole;
  shopId: string;
}

export interface LoginRequestDto {
  mobileNumber?: string;
  userId?: string;
  pin?: string;
  password?: string;
  role?: string;
  melaName?: string;
}

export interface AuthenticatedUserResponse {
  id: string;
  mobileNumber: string;
  userCode: string | null;
  fullName: string;
  artisanName: string;
  role: string;
  roleCode: UserRole;
  shopId: string;
  stallNo: string;
  shgName: string | null;
  melaName: string;
  assignedMela: string;
  lastLoginAt: Date | null;
}

export interface LoginResponseDto {
  accessToken: string;
  tokenType: 'Bearer';
  expiresIn: string;
  user: AuthenticatedUserResponse;
}
