// src/lib/auth.ts
'use server';

import type { User, Role, AuthSession, UserProfile } from './types';
// In a real app, this would interact with cookies or headers to get session info
// For simulation, we'll use a simple in-memory "session"

let MOCK_CURRENT_SESSION: AuthSession | null = null;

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
  MOCK_CURRENT_SESSION = null; // Clear expired session
  return null;
}

export async function getCurrentUserWithRole(): Promise<{ user: UserProfile; role: Role } | { user: null; role: 'anonymous' }> {
  const user = await getCurrentUser();
  if (user) {
    return { user, role: user.role };
  }
  return { user: null, role: 'anonymous' };
}

// Placeholder for checking if a user has a specific permission
// In a real RBAC system, this would be more complex
export async function hasPermission(
  requiredRole: Role | Role[]
): Promise<boolean> {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return false;
  }

  const rolesToCheck = Array.isArray(requiredRole) ? requiredRole : [requiredRole];
  return rolesToCheck.includes(currentUser.role);
}
