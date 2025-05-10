// src/services/userService.ts
'use server';

import type { User, Role, UserProfile } from '@/lib/types';
import { hashPassword, verifyPassword } from './authService'; // Simulated password hashing
import { campaignsStore, clearCampaignsByOrganizer } from './campaignService'; // Used for cascade delete simulation

// SENSITIVE: In-memory store for users. Replace with a database in production.
// Ensure passwords are never stored in plaintext.
export let usersStore: User[] = [];

// Initialize with a mock admin user if the store is empty
const initializeMockAdmin = async () => {
  if (usersStore.find(u => u.email === 'admin@kipochi.app')) return;

  const adminPasswordHash = await hashPassword('AdminPassword123!'); // Simulate hashing
  const adminUser: User = {
    id: 'admin-user-001',
    email: 'admin@kipochi.app',
    passwordHash: adminPasswordHash,
    name: 'Kipochi Admin',
    role: 'admin',
    phoneNumber: '+254000000000',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  usersStore.push(adminUser);
  console.log('[USER_SERVICE_INFO] Mock admin user initialized.');
};
initializeMockAdmin();


export async function findUserById(id: string): Promise<UserProfile | undefined> {
  const user = usersStore.find(u => u.id === id);
  if (!user) return undefined;
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...userProfile } = user;
  return userProfile;
}

export async function findUserByEmail(email: string): Promise<User | undefined> {
  return usersStore.find(u => u.email.toLowerCase() === email.toLowerCase());
}

export async function createUser(data: Omit<User, 'id' | 'createdAt' | 'updatedAt' | 'role'> & { role?: Role }): Promise<UserProfile> {
  const existingUser = await findUserByEmail(data.email);
  if (existingUser) {
    throw new Error('User with this email already exists.');
  }

  const pseudoUuidV4 = () => 'user-' + 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => (Math.random() * 16 | 0).toString(16));

  const newUser: User = {
    id: pseudoUuidV4(),
    ...data,
    role: data.role || 'donor', // Default role
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  usersStore.push(newUser);
  console.log(`[USER_SERVICE_INFO] User created: ${newUser.email}, Role: ${newUser.role}`);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...userProfile } = newUser;
  return userProfile;
}

export async function updateUser(id: string, data: Partial<Omit<UserProfile, 'id' | 'email' | 'createdAt' | 'updatedAt' | 'role'>>): Promise<UserProfile | undefined> {
  const userIndex = usersStore.findIndex(u => u.id === id);
  if (userIndex === -1) {
    return undefined;
  }
  usersStore[userIndex] = {
    ...usersStore[userIndex],
    ...data,
    updatedAt: new Date().toISOString(),
  };
  console.log(`[USER_SERVICE_INFO] User updated: ${usersStore[userIndex].email}`);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...userProfile } = usersStore[userIndex];
  return userProfile;
}

export async function deleteUser(id: string): Promise<boolean> {
  const userIndex = usersStore.findIndex(u => u.id === id);
  if (userIndex === -1) {
    return false;
  }
  const deletedUser = usersStore.splice(userIndex, 1)[0];
  console.log(`[USER_SERVICE_INFO] User deleted: ${deletedUser.email}`);
  // Simulate cascade delete for campaigns organized by this user
  clearCampaignsByOrganizer(id);
  return true;
}

export async function updateUserRole(id: string, newRole: Role): Promise<UserProfile | undefined> {
  const userIndex = usersStore.findIndex(u => u.id === id);
  if (userIndex === -1) {
    return undefined;
  }
  usersStore[userIndex].role = newRole;
  usersStore[userIndex].updatedAt = new Date().toISOString();
  console.log(`[USER_SERVICE_INFO] User role updated: ${usersStore[userIndex].email} to ${newRole}`);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { passwordHash, ...userProfile } = usersStore[userIndex];
  return userProfile;
}


export async function requestPasswordReset(email: string): Promise<boolean> {
  const user = await findUserByEmail(email);
  if (!user) {
    console.warn(`[USER_SERVICE_WARN] Password reset requested for non-existent email: ${email}`);
    return false; // Don't reveal if email exists for security reasons in a real app
  }
  const resetToken = `sim_reset_token_${Math.random().toString(36).substring(7)}`;
  console.log(`[USER_SERVICE_INFO] Password reset requested for ${email}. Token: ${resetToken}. In a real app, this token would be emailed with an expiry.`);
  // TODO: Store reset token with expiry associated with user.id
  return true;
}

export async function resetPassword(token: string, newPassword PlainTextPassword): Promise<boolean> {
  console.warn("[USER_SERVICE_WARN] Mock password reset. In a real app, validate token, find user, hash new password, and update.");
  // TODO: Validate token, find user, hash newPassword, update user's passwordHash
  if (token.startsWith('sim_reset_token_')) {
      const userToUpdate = usersStore[0]; // Just for simulation, update first user
      if (userToUpdate) {
          userToUpdate.passwordHash = await hashPassword(newPassword);
          userToUpdate.updatedAt = new Date().toISOString();
          console.log(`[USER_SERVICE_INFO] Password reset for user ${userToUpdate.email} (simulated).`);
          return true;
      }
  }
  return false;
}

// Helper to get all users (for admin views, typically with pagination)
export async function getAllUsers(): Promise<UserProfile[]> {
    return usersStore.map(user => {
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { passwordHash, ...userProfile } = user;
        return userProfile;
    });
}

// Type for plain text password, for clarity in function signatures
export type PlainTextPassword = string;
