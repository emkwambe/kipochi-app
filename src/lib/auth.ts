// src/lib/auth.ts
'use server';

import type { User, Role, AuthSession, UserProfile } from './types';
// In a real app, this would interact with cookies or headers to get session info
// For simulation, we'll use a simple in-memory "session"

let MOCK_CURRENT_SESSION: AuthSession | null = null;

const MOCK_ADMIN_PROFILE: UserProfile = {
  id: 'admin-user-001',
  email: 'admin@kipochi.app',
  name: 'Kipochi Admin (Dev Default)',
  role: 'admin',
  accountType: 'corporate',
  phoneNumber: '+254000000000',
  createdAt: new Date(2024, 0, 1).toISOString(), // Use a fixed date for consistency
  updatedAt: new Date(2024, 0, 1).toISOString(),
  avatarUrl: 'https://picsum.photos/seed/adminavatar/100/100',
};

// Simulates setting a session on login
export async function setMockSession(user: UserProfile, token: string): Promise<void> {
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString(); // 1 hour expiry
  MOCK_CURRENT_SESSION = { user, token, expiresAt };
  console.log(`[AUTH_SIM_INFO] Mock session set for user: ${user.email}`);
}

// Simulates clearing a session on logout
export async function clearMockSession(): Promise<void> {
  MOCK_CURRENT_SESSION = null;
  console.log('[AUTH_SIM_INFO] Mock session cleared.');
}

export async function getCurrentUser(): Promise<UserProfile | null> {
  // In a real app, you'd verify the token from cookies/headers
  if (MOCK_CURRENT_SESSION && new Date(MOCK_CURRENT_SESSION.expiresAt) > new Date()) {
    return MOCK_CURRENT_SESSION.user;
  }
  // If no active session, default to admin for development convenience
  console.warn('[AUTH_SIM_WARN] No active session, defaulting to mock admin user for development.');
  return MOCK_ADMIN_PROFILE;
}

export async function getCurrentUserWithRole(): Promise<{ user: UserProfile; role: Role } | { user: null; role: 'anonymous' }> {
  const user = await getCurrentUser();
  if (user) {
    return { user, role: user.role };
  }
  // This part should ideally not be reached if getCurrentUser defaults to an admin.
  // However, keeping it for logical completeness in case default behavior changes.
  return { user: null, role: 'anonymous' };
}

// Placeholder for checking if a user has a specific permission
// In a real RBAC system, this would be more complex
export async function hasPermission(
  requiredRole: Role | Role[]
): Promise<boolean> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return false; // Should not happen if getCurrentUser defaults to admin
  }

  const rolesToCheck = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
  return rolesToCheck.includes(currentUser.role);
}
