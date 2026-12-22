import { UserRole } from "@prisma/client";
import { NextResponse } from "next/server";

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  phone?: string | null;
};

export const ROLE_HIERARCHY: Record<UserRole, number> = {
  VIEWER: 1,
  CITIZEN: 1,
  FIELD_VALIDATOR: 2,
  CSR_FUNDER: 3,
  GOVT_PLANNER: 4,
  OFFICIAL: 4,
  ADMIN: 5,
};

export function hasAnyRole(userRole: UserRole, allowed: readonly UserRole[]): boolean {
  return allowed.includes(userRole);
}

export function apiError(
  status: number,
  code: string,
  message: string,
  details?: unknown
): NextResponse {
  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
    },
    { status }
  );
}

export const ROLE_CAPABILITIES = {
  SCAN_AND_ENRICH: [UserRole.ADMIN, UserRole.GOVT_PLANNER, UserRole.OFFICIAL] as const,
  VALIDATE_FIELD: [
    UserRole.ADMIN,
    UserRole.GOVT_PLANNER,
    UserRole.OFFICIAL,
    UserRole.FIELD_VALIDATOR,
  ] as const,
  COMPLAINT_SUBMIT: [
    UserRole.ADMIN,
    UserRole.CITIZEN,
    UserRole.GOVT_PLANNER,
    UserRole.OFFICIAL,
    UserRole.FIELD_VALIDATOR,
  ] as const,
  COMPLAINT_OFFICIAL: [UserRole.ADMIN, UserRole.OFFICIAL, UserRole.GOVT_PLANNER] as const,
  OPTIMIZE_AND_PLAN: [
    UserRole.ADMIN,
    UserRole.GOVT_PLANNER,
    UserRole.OFFICIAL,
    UserRole.CSR_FUNDER,
  ] as const,
  MONITOR_AND_MRV: [
    UserRole.ADMIN,
    UserRole.GOVT_PLANNER,
    UserRole.OFFICIAL,
    UserRole.CSR_FUNDER,
  ] as const,
  ADMIN_ONLY: [UserRole.ADMIN] as const,
  ANY_AUTHENTICATED: [
    UserRole.ADMIN,
    UserRole.GOVT_PLANNER,
    UserRole.OFFICIAL,
    UserRole.CSR_FUNDER,
    UserRole.FIELD_VALIDATOR,
    UserRole.CITIZEN,
    UserRole.VIEWER,
  ] as const,
};
