import { Request } from 'express';

export interface AuthenticatedUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  isPlatformAdmin: boolean;
  platformRoles: string[];
  platformPermissions: string[];
}

export interface VerifiedTenantContext {
  tenantId: string | null;
  institutionId: string | null;
  membershipId: string | null;
  isPlatformScope: boolean;
  permissions: Set<string>;
}

export interface AuthenticatedRequest extends Request {
  user: AuthenticatedUser;
  tenantContext: VerifiedTenantContext;
}
