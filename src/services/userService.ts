// src/services/userService.ts
'use server';

import prisma from '@/lib/prisma';
import type { User as PrismaUser, Prisma, AccountType as PrismaAccountType, RoleType as PrismaRoleType, OnboardingStatus as PrismaOnboardingStatus, SubscriptionTier as PrismaSubscriptionTier } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { cache } from '@/lib/cache';
import { sendKafkaMessage, KAFKA_TOPIC_USER_EVENTS } from '@/lib/messageBroker';
import { auditService } from './auditService';
import type { Role, UserProfile, PlainTextPassword } from '@/lib/types'; // Keep existing Role for mapping

// Type definitions for service methods
export interface UserWithStats extends PrismaUser {
  campaignCount?: number;
  totalDonationsAmount?: number; // sum of donations
}

export interface UserRegistrationData {
  name: string;
  email: string;
  password: PlainTextPassword;
  phoneNumber?: string;
  accountType?: PrismaAccountType; // From Prisma enum
  organizationName?: string;
  taxId?: string;
  role?: PrismaRoleType; // Added role
}

export interface UserLoginData {
  email: string;
  password: PlainTextPassword;
}

export interface UserUpdateData {
  name?: string;
  phoneNumber?: string;
  organizationName?: string;
  taxId?: string;
  emailVerified?: boolean;
  phoneVerified?: boolean;
  kycVerified?: boolean;
  amlStatus?: string;
  accountType?: PrismaAccountType;
  role?: PrismaRoleType;
  onboardingStatus?: PrismaOnboardingStatus;
  subscription?: PrismaSubscriptionTier;
}


class UserService {
  private readonly CACHE_TTL_SECONDS = 300; // 5 minutes
  private readonly CACHE_PREFIX = 'user:';
  private readonly KAFKA_USER_EVENTS_TOPIC = 'kipochi_user_events';


  private mapPrismaUserToUserProfile(user: PrismaUser): UserProfile {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password, verificationCode, ...userProfileData } = user;
    return {
      ...userProfileData,
      // Map Prisma enums to string literals if your UserProfile type expects strings
      role: user.role as Role, // Cast PrismaRoleType to your app's Role type
      accountType: user.accountType as UserProfile['accountType'],
      // Add other mappings if necessary, e.g., for onboardingStatus
    };
  }
  
  private async clearUserCache(userId: string, email?: string): Promise<void> {
    const keysToDel = [`${this.CACHE_PREFIX}${userId}`, `${this.CACHE_PREFIX}stats:${userId}`];
    if (email) {
      keysToDel.push(`${this.CACHE_PREFIX}email:${email}`);
    }
    await cache.del(keysToDel.join(' ')); // Assuming cache.del can take multiple keys or needs a loop
    console.info(`[CACHE_CLEARED_USER_SERVICE] Cleared cache for user ID: ${userId} ${email ? 'and email: ' + email : ''}`);
  }

  async register(data: UserRegistrationData): Promise<UserProfile> {
    try {
      const existingUser = await prisma.user.findFirst({
        where: {
          OR: [
            { email: data.email },
            ...(data.phoneNumber ? [{ phoneNumber: data.phoneNumber }] : []),
          ],
        },
      });

      if (existingUser) {
        throw new Error('User with this email or phone number already exists');
      }

      const hashedPassword = await bcrypt.hash(data.password, 10);
      const verificationCode = Math.random().toString(36).substring(2, 8).toUpperCase();

      const user = await prisma.user.create({
        data: {
          name: data.name,
          email: data.email,
          password: hashedPassword,
          phoneNumber: data.phoneNumber,
          accountType: data.accountType || 'INDIVIDUAL',
          role: data.role || 'DONOR', // Default role
          organizationName: data.organizationName,
          taxId: data.taxId,
          onboardingStatus: 'BASIC_INFO_COMPLETED',
          verificationCode: verificationCode,
        },
      });

      await sendKafkaMessage(this.KAFKA_USER_EVENTS_TOPIC, [{
        key: user.id,
        value: JSON.stringify({ type: 'USER_REGISTERED', payload: { userId: user.id, email: user.email, accountType: user.accountType } }),
      }]);

      await auditService.log({
        userId: user.id,
        action: 'USER_REGISTERED',
        entity: 'User',
        entityId: user.id,
        changes: { email: user.email, accountType: user.accountType, role: user.role },
        status: 'SUCCESS',
      });
      
      const userProfile = this.mapPrismaUserToUserProfile(user);
      await cache.set(`${this.CACHE_PREFIX}${user.id}`, userProfile, this.CACHE_TTL_SECONDS);
      await cache.set(`${this.CACHE_PREFIX}email:${user.email}`, user.id, this.CACHE_TTL_SECONDS);

      return userProfile;
    } catch (error: any) {
      console.error('[USER_SERVICE_REGISTER_ERROR]', error.message);
      await auditService.log({
        action: 'USER_REGISTERED_FAILED',
        entity: 'User',
        details: { email: data.email, error: error.message },
        status: 'FAILURE',
      });
      throw error;
    }
  }

  async login(data: UserLoginData): Promise<{ user: UserProfile; token: string /* Mock token for now */ } | null> {
    try {
      const cachedUserId = await cache.get<string>(`${this.CACHE_PREFIX}email:${data.email}`);
      let userRecord: PrismaUser | null = null;

      if (cachedUserId) {
        const cachedUser = await cache.get<PrismaUser>(`${this.CACHE_PREFIX}${cachedUserId}`);
        if (cachedUser) userRecord = cachedUser;
      }
      
      if (!userRecord) {
        userRecord = await prisma.user.findUnique({ where: { email: data.email } });
        if (userRecord) {
          await cache.set(`${this.CACHE_PREFIX}${userRecord.id}`, userRecord, this.CACHE_TTL_SECONDS);
          await cache.set(`${this.CACHE_PREFIX}email:${userRecord.email}`, userRecord.id, this.CACHE_TTL_SECONDS);
        }
      }

      if (!userRecord) return null;

      const isValidPassword = await bcrypt.compare(data.password, userRecord.password);
      if (!isValidPassword) return null;

      // Simulate token generation
      const token = `mock-jwt-token-${userRecord.id}-${Date.now()}`;
      
      // Non-blocking update for last login
      prisma.user.update({ where: { id: userRecord.id }, data: { updatedAt: new Date() } }).catch(console.error);

      await sendKafkaMessage(this.KAFKA_USER_EVENTS_TOPIC, [{
        key: userRecord.id,
        value: JSON.stringify({ type: 'USER_LOGGED_IN', payload: { userId: userRecord.id } }),
      }]);
      
      await auditService.log({
        userId: userRecord.id,
        action: 'USER_LOGGED_IN',
        entity: 'User',
        entityId: userRecord.id,
        status: 'SUCCESS',
      });
      
      return { user: this.mapPrismaUserToUserProfile(userRecord), token };

    } catch (error: any) {
      console.error('[USER_SERVICE_LOGIN_ERROR]', error.message);
      await auditService.log({
        action: 'USER_LOGIN_FAILED',
        entity: 'User',
        details: { email: data.email, error: error.message },
        status: 'FAILURE',
      });
      throw error;
    }
  }

  async getById(id: string): Promise<UserWithStats | null> {
    try {
      const cacheKey = `${this.CACHE_PREFIX}${id}`;
      const cachedUser = await cache.get<UserWithStats>(cacheKey);
      if (cachedUser) return cachedUser;

      const user = await prisma.user.findUnique({
        where: { id },
        include: { _count: { select: { campaigns: true, donations: { where: { status: 'SUCCEEDED' } } } } },
      });

      if (!user) return null;
      
      const totalDonationsResult = await prisma.donation.aggregate({
        _sum: { amount: true },
        where: { donorId: id, status: 'SUCCEEDED' },
      });

      const userWithStats: UserWithStats = {
        ...user,
        campaignCount: user._count.campaigns,
        totalDonationsAmount: totalDonationsResult._sum.amount?.toNumber() || 0,
      };

      await cache.set(cacheKey, userWithStats, this.CACHE_TTL_SECONDS);
      return userWithStats;
    } catch (error: any) {
      console.error(`[USER_SERVICE_GETBYID_ERROR] ID: ${id}`, error.message);
      throw error;
    }
  }
  
  async getByEmail(email: string): Promise<UserWithStats | null> {
    try {
      const cachedUserId = await cache.get<string>(`${this.CACHE_PREFIX}email:${email}`);
      if (cachedUserId) {
        const userById = await this.getById(cachedUserId);
        if (userById) return userById;
      }

      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) return null;

      await cache.set(`${this.CACHE_PREFIX}email:${email}`, user.id, this.CACHE_TTL_SECONDS);
      return this.getById(user.id); // This will fetch with stats and cache it
    } catch (error: any) {
      console.error(`[USER_SERVICE_GETBYEMAIL_ERROR] Email: ${email}`, error.message);
      throw error;
    }
  }
  
  async findByPhoneNumber(phoneNumber: string): Promise<UserProfile | null> {
     try {
      // Basic normalization - a more robust one might be needed
      const normalizedPhone = phoneNumber.replace(/\D/g, '').slice(-9); // Example: last 9 digits
      const user = await prisma.user.findFirst({
        where: { phoneNumber: { endsWith: normalizedPhone } }, // Or a more precise match
      });
      return user ? this.mapPrismaUserToUserProfile(user) : null;
    } catch (error: any) {
      console.error(`[USER_SERVICE_FINDBYPHONENUMBER_ERROR] Phone: ${phoneNumber}`, error.message);
      throw error;
    }
  }


  async update(id: string, data: UserUpdateData): Promise<UserProfile> {
    try {
      const userToUpdate = await prisma.user.findUnique({ where: { id } });
      if (!userToUpdate) throw new Error('User not found for update.');

      const updatedUser = await prisma.user.update({
        where: { id },
        data: {
            name: data.name,
            phoneNumber: data.phoneNumber,
            organizationName: data.organizationName,
            taxId: data.taxId,
            emailVerified: data.emailVerified,
            phoneVerified: data.phoneVerified,
            kycVerified: data.kycVerified,
            amlStatus: data.amlStatus,
            accountType: data.accountType as PrismaAccountType, // Ensure type compatibility
            role: data.role as PrismaRoleType,
            onboardingStatus: data.onboardingStatus as PrismaOnboardingStatus,
            subscription: data.subscription as PrismaSubscriptionTier,
            updatedAt: new Date(),
        },
      });

      await this.clearUserCache(id, updatedUser.email);
      
      await sendKafkaMessage(this.KAFKA_USER_EVENTS_TOPIC, [{
        key: id,
        value: JSON.stringify({ type: 'USER_UPDATED', payload: { userId: id, changes: Object.keys(data) } }),
      }]);

      await auditService.log({
        userId: id, // Or the ID of the admin performing the update
        action: 'USER_UPDATED',
        entity: 'User',
        entityId: id,
        changes: data as any, // Cast if Prisma.JsonValue is needed
        status: 'SUCCESS',
      });
      
      return this.mapPrismaUserToUserProfile(updatedUser);

    } catch (error: any) {
      console.error(`[USER_SERVICE_UPDATE_ERROR] ID: ${id}`, error.message);
      await auditService.log({
        userId: id,
        action: 'USER_UPDATE_FAILED',
        entity: 'User',
        entityId: id,
        details: { error: error.message },
        status: 'FAILURE',
      });
      throw error;
    }
  }
  
  async updateUserRole(id: string, newRole: PrismaRoleType): Promise<UserProfile> {
    return this.update(id, { role: newRole });
  }

  async deleteUser(id: string, performingUserId: string): Promise<boolean> {
    try {
      const userToDelete = await prisma.user.findUnique({ where: { id } });
      if (!userToDelete) return false;

      // Add more complex checks here if needed (e.g., cannot delete self, cannot delete last admin)
      await prisma.user.delete({ where: { id } });
      
      await this.clearUserCache(id, userToDelete.email);

      await sendKafkaMessage(this.KAFKA_USER_EVENTS_TOPIC, [{
        key: id,
        value: JSON.stringify({ type: 'USER_DELETED', payload: { userId: id, deletedBy: performingUserId } }),
      }]);

      await auditService.log({
        userId: performingUserId,
        action: 'USER_DELETED',
        entity: 'User',
        entityId: id,
        details: { deletedUserEmail: userToDelete.email },
        status: 'SUCCESS',
      });
      return true;
    } catch (error: any) {
      console.error(`[USER_SERVICE_DELETE_ERROR] ID: ${id}`, error.message);
      await auditService.log({
        userId: performingUserId,
        action: 'USER_DELETE_FAILED',
        entity: 'User',
        entityId: id,
        details: { error: error.message },
        status: 'FAILURE',
      });
      throw error;
    }
  }

  async getAll(options?: {
    page?: number;
    limit?: number;
    accountType?: PrismaAccountType;
    subscription?: PrismaSubscriptionTier;
    role?: PrismaRoleType;
    search?: string;
  }): Promise<{ users: UserProfile[]; total: number, totalPages: number }> {
    try {
      const page = options?.page || 1;
      const limit = options?.limit || 20;
      const skip = (page - 1) * limit;

      const where: Prisma.UserWhereInput = {};
      if (options?.accountType) where.accountType = options.accountType;
      if (options?.subscription) where.subscription = options.subscription;
      if (options?.role) where.role = options.role;
      if (options?.search) {
        where.OR = [
          { name: { contains: options.search, mode: 'insensitive' } },
          { email: { contains: options.search, mode: 'insensitive' } },
          { organizationName: { contains: options.search, mode: 'insensitive' } },
        ];
      }

      const [usersData, total] = await prisma.$transaction([
        prisma.user.findMany({
          where,
          skip,
          take: limit,
          orderBy: { createdAt: 'desc' },
        }),
        prisma.user.count({ where }),
      ]);
      
      const users = usersData.map(u => this.mapPrismaUserToUserProfile(u));
      const totalPages = Math.ceil(total / limit);

      return { users, total, totalPages };
    } catch (error: any) {
      console.error('[USER_SERVICE_GETALL_ERROR]', error.message);
      throw error;
    }
  }
  
  // Placeholder for password reset logic - would involve generating a secure token, storing it with expiry, and emailing it.
  async requestPasswordReset(email: string): Promise<boolean> {
    console.warn(`[USER_SERVICE_MOCK] Password reset requested for ${email}. In production, implement token generation and email sending.`);
    const user = await prisma.user.findUnique({ where: { email }});
    if (!user) return false; // Don't reveal if user exists for security
    // Simulate success
    await auditService.log({ action: 'PASSWORD_RESET_REQUESTED', entity: 'User', entityId: user.id, details: { email }, status: 'SUCCESS' });
    return true;
  }

  async resetPassword(token: string, newPassword: PlainTextPassword): Promise<boolean> {
    console.warn(`[USER_SERVICE_MOCK] Password reset attempt with token ${token}. In production, validate token, find user, hash new password, and update.`);
    // Simulate finding user by token (in a real app, you'd have a PasswordResetToken table)
    // For now, let's assume token is just the user's email for mock purposes (highly insecure)
    const user = await prisma.user.findUnique({ where: { email: token }});
    if (!user) return false;

    const hashedPassword = await bcrypt.hash(newPassword, 10);
    await prisma.user.update({ where: {id: user.id }, data: { password: hashedPassword, verificationCode: null /* Clear any old codes */ }});
    await this.clearUserCache(user.id, user.email);
    await auditService.log({ userId: user.id, action: 'PASSWORD_RESET_COMPLETED', entity: 'User', entityId: user.id, status: 'SUCCESS' });
    return true;
  }
}

export const userService = new UserService();
