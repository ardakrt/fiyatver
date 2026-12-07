export interface RoleBearingUser {
  role?: string | null;
}

export function hasAdminRole(user: RoleBearingUser | null | undefined): boolean {
  if (!user || typeof user.role !== 'string') {
    return false;
  }
  return user.role.trim().toLowerCase() === 'admin';
}

export function resolveUserRole(user: RoleBearingUser | null | undefined): 'admin' | 'user' {
  return hasAdminRole(user) ? 'admin' : 'user';
}
