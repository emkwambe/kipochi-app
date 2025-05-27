// src/services/userService.ts - Migrated to use Prisma with PostgreSQL
'use server';

import prisma from '@/lib/prisma';
import type { User as PrismaUser, Prisma, AccountType as PrismaAccountType, RoleType as PrismaRoleType, OnboardingStatus as PrismaOnboardingStatus, SubscriptionTier as PrismaSubscriptionTier } from '@prisma/client';
import bcrypt from 'bcryptjs';
import { cache } from '@/lib/cache';
import { sendKafkaMessage, KAFKA_TOPIC_USER_EVENTS } from '@/lib/messageBroker'; // Corrected import
import { auditService } from './auditService';
import type { Role, UserProfile, PlainTextPassword } from '@/lib/types'; // For mapping

// Type definitions for service methods
export interface UserWithStats extends PrismaUser {
  campaignCount?: number;
  totalDonationsAmount?: number; 
}

export interface UserRegistrationData {
  name: string;
  email: string;
  password: PlainTextPassword;
  phoneNumber?: string;
  accountType?: PrismaAccountType;
  organizationName?: string;
  taxId?: string;
  role?: PrismaRoleType;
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
  avatarUrl?: string;
}

class UserService {
  private readonly CACHE_TTL_SECONDS = 300; // 5 minutes
  private readonly CACHE_PREFIX = 'user:';

  // Helper to map PrismaUser to UserProfile (omitting password)
  private mapPrismaUserToUserProfile(user: PrismaUser | UserWithStats): UserProfile {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { password, verificationCode, _count, ...userProfileData } = user as any; // Cast to access _count
    return {
      ...userProfileData,
      id: user.id, // ensure id is present
      name: user.name,
      email: user.email,
      role: user.role as Role, // Cast PrismaRoleType to app's Role type
      accountType: user.accountType as UserProfile['accountType'],
      createdAt: user.createdAt.toISOString(),
      updatedAt: user.updatedAt.toISOString(),
      // campaignCount and totalDonationsAmount are optional in UserProfile, handle if they exist on UserWithStats
      ...(user.hasOwnProperty('campaignCount') && { campaignCount: (user as UserWithStats).campaignCount }),
      ...(user.hasOwnProperty('totalDonationsAmount') && { totalDonationsAmount: (user as UserWithStats).totalDonationsAmount }),
    };
  }

  private async clearUserCache(userId: string, email?: string): Promise<void> {
    const keysToDel: string[] = [`${this.CACHE_PREFIX}${userId}`, `${this.CACHE_PREFIX}stats:${userId}`];
    if (email) {
      keysToDel.push(`${this.CACHE_PREFIX}email:${email}`);
    }
    // Assuming cache.del can take multiple keys or needs a loop. If it takes one, loop it.
    for (const key of keysToDel) {
      await cache.del(key);
    }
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
          role: data.role || 'DONOR',
          organizationName: data.organizationName,
          taxId: data.taxId,
          onboardingStatus: 'BASIC_INFO_COMPLETED',
          verificationCode: verificationCode,
        },
      });

      await sendKafkaMessage(KAFKA_TOPIC_USER_EVENTS, [{
        key: user.id,
        value: JSON.stringify({ type: 'USER_REGISTERED', payload: { userId: user.id, email: user.email, accountType: user.accountType, role: user.role } }),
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

  async login(data: UserLoginData): Promise<{ user: UserProfile; token: string } | null> {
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
          await cache.set(`${this.CACHE_PREFIX}${userRecord.id}`, this.mapPrismaUserToUserProfile(userRecord), this.CACHE_TTL_SECONDS);
          await cache.set(`${this.CACHE_PREFIX}email:${userRecord.email}`, userRecord.id, this.CACHE_TTL_SECONDS);
        }
      }

      if (!userRecord) return null;

      const isValidPassword = await bcrypt.compare(data.password, userRecord.password);
      if (!isValidPassword) return null;

      const token = `mock-jwt-token-${userRecord.id}-${Date.now()}`;
      
      prisma.user.update({ where: { id: userRecord.id }, data: { updatedAt: new Date() } }).catch(console.error);

      await sendKafkaMessage(KAFKA_TOPIC_USER_EVENTS, [{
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

  async getById(id: string): Promise<UserProfile | null> {
    try {
      const cacheKey = `${this.CACHE_PREFIX}${id}`;
      const cachedUser = await cache.get<UserProfile>(cacheKey);
      if (cachedUser) return cachedUser;

      const user = await prisma.user.findUnique({
        where: { id },
        // include: { _count: { select: { campaigns: true, donations: { where: { status: 'SUCCEEDED' } } } } },
      });

      if (!user) return null;
      
      // Stats can be fetched separately or via a more complex query if needed for UserProfile directly
      // For now, mapPrismaUserToUserProfile will handle base fields.
      const userProfile = this.mapPrismaUserToUserProfile(user);
      await cache.set(cacheKey, userProfile, this.CACHE_TTL_SECONDS);
      return userProfile;
    } catch (error: any) {
      console.error(`[USER_SERVICE_GETBYID_ERROR] ID: ${id}`, error.message);
      throw error;
    }
  }
  
  async getByEmail(email: string): Promise<UserProfile | null> {
    try {
      const cachedUserId = await cache.get<string>(`${this.CACHE_PREFIX}email:${email}`);
      if (cachedUserId) {
        const userById = await this.getById(cachedUserId);
        if (userById) return userById;
      }

      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) return null;

      await cache.set(`${this.CACHE_PREFIX}email:${email}`, user.id, this.CACHE_TTL_SECONDS);
      return this.getById(user.id);
    } catch (error: any) {
      console.error(`[USER_SERVICE_GETBYEMAIL_ERROR] Email: ${email}`, error.message);
      throw error;
    }
  }
  
  async findUserByPhoneNumber(phoneNumber: string): Promise<UserProfile | null> {
     try {
      const normalizedPhone = phoneNumber.replace(/\D/g, '').slice(-9); 
      const user = await prisma.user.findFirst({
        where: { phoneNumber: { endsWith: normalizedPhone } }, 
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
            accountType: data.accountType, 
            role: data.role,
            onboardingStatus: data.onboardingStatus,
            subscription: data.subscription,
            avatarUrl: data.avatarUrl,
            updatedAt: new Date(),
        },
      });

      await this.clearUserCache(id, updatedUser.email);
      
      await sendKafkaMessage(KAFKA_TOPIC_USER_EVENTS, [{
        key: id,
        value: JSON.stringify({ type: 'USER_UPDATED', payload: { userId: id, changes: Object.keys(data) } }),
      }]);

      await auditService.log({
        userId: id, 
        action: 'USER_UPDATED',
        entity: 'User',
        entityId: id,
        changes: data as any, 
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

      await prisma.user.delete({ where: { id } });
      
      await this.clearUserCache(id, userToDelete.email);

      await sendKafkaMessage(KAFKA_TOPIC_USER_EVENTS, [{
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
  
  async requestPasswordReset(email: string): Promise<string | null> {
    try {
      const user = await prisma.user.findUnique({ where: { email } });
      if (!user) return null; 

      const resetCode = Math.random().toString(36).substring(2, 10).toUpperCase();
      await prisma.user.update({
        where: { id: user.id },
        data: { verificationCode: resetCode, updatedAt: new Date() }, // Store reset code
      });

      await sendKafkaMessage(KAFKA_TOPIC_USER_EVENTS, [{
        key: user.id,
        value: JSON.stringify({ type: 'USER_PASSWORD_RESET_REQUESTED', payload: { userId: user.id, email: user.email, resetCode } }),
      }]);
      
      await auditService.log({ userId: user.id, action: 'PASSWORD_RESET_REQUESTED', entity: 'User', entityId: user.id, details: { email }, status: 'SUCCESS' });
      return resetCode; // Return code for email sending simulation
    } catch (error: any) {
      console.error('[USER_SERVICE_REQUEST_PASSWORD_RESET_ERROR]', error.message);
      await auditService.log({ action: 'PASSWORD_RESET_REQUEST_FAILED', entity: 'User', details: { email, error: error.message }, status: 'FAILURE' });
      throw error;
    }
  }

  async resetPassword(email: string, code: string, newPassword: PlainTextPassword): Promise<boolean> {
    try {
      const user = await prisma.user.findUnique({ where: { email } });
      if (!user || user.verificationCode !== code) {
        await auditService.log({ action: 'PASSWORD_RESET_FAILED', entity: 'User', details: { email, reason: 'Invalid code or user' }, status: 'FAILURE' });
        return false;
      }

      const hashedPassword = await bcrypt.hash(newPassword, 10);
      await prisma.user.update({
        where: { id: user.id },
        data: { password: hashedPassword, verificationCode: null, emailVerified: user.emailVerified || true, updatedAt: new Date() }, // Optionally mark email as verified
      });

      await this.clearUserCache(user.id, user.email);
      
      await sendKafkaMessage(KAFKA_TOPIC_USER_EVENTS, [{
        key: user.id,
        value: JSON.stringify({ type: 'USER_PASSWORD_RESET_COMPLETED', payload: { userId: user.id } }),
      }]);
      
      await auditService.log({ userId: user.id, action: 'PASSWORD_RESET_COMPLETED', entity: 'User', entityId: user.id, status: 'SUCCESS' });
      return true;
    } catch (error: any) {
      console.error('[USER_SERVICE_RESET_PASSWORD_ERROR]', error.message);
      await auditService.log({ action: 'PASSWORD_RESET_FAILED', entity: 'User', details: { email, error: error.message }, status: 'FAILURE' });
      throw error;
    }
  }

  // Placeholder: Real implementation would involve calling user.hasPermission defined in user's code
  async hasPermission(userId: string, action: string): Promise<boolean> {
    try {
      const user = await this.getById(userId); // This now returns UserProfile
      if (!user) return false;

      // Basic role-based permission check
      const permissions: Record<Role, string[]> = {
        admin: ['*'], // Admin can do everything
        corporate: ['create_campaign', 'view_analytics', 'manage_donations'],
        organizer: ['create_campaign', 'view_analytics', 'manage_donations', 'add_impact_story'],
        donor: ['make_donation', 'view_campaigns'],
        anonymous: ['view_campaigns'],
      };
      
      const userPermissions = permissions[user.role] || [];
      return userPermissions.includes('*') || userPermissions.includes(action);
    } catch (error) {
      console.error('Permission check error:', error);
      return false;
    }
  }
  
  // Placeholder for email verification logic
  async verifyEmail(userId: string, code: string): Promise<boolean> {
    try {
        const user = await prisma.user.findUnique({
            where: {id: userId},
            select: {verificationCode: true, emailVerified: true}
        });

        if (!user || user.emailVerified || user.verificationCode !== code) {
            await auditService.log({action: 'EMAIL_VERIFICATION_FAILED', entity: 'User', entityId: userId, details: {reason: 'Invalid code or user'}, status: 'FAILURE'});
            return false;
        }

        await prisma.user.update({
            where: {id: userId},
            data: {emailVerified: true, verificationCode: null, updatedAt: new Date()}
        });
        await this.clearUserCache(userId);
        await sendKafkaMessage(KAFKA_TOPIC_USER_EVENTS, [{ key: userId, value: JSON.stringify({ type: 'USER_EMAIL_VERIFIED', payload: { userId }}) }]);
        await auditService.log({userId, action: 'EMAIL_VERIFIED', entity: 'User', entityId: userId, status: 'SUCCESS'});
        return true;
    } catch (error: any) {
        console.error('[USER_SERVICE_VERIFY_EMAIL_ERROR]', error.message);
        await auditService.log({action: 'EMAIL_VERIFICATION_FAILED', entity: 'User', entityId: userId, details: {error: error.message}, status: 'FAILURE'});
        throw error;
    }
  }

}

export const userService = new UserService();

// No need for initialize or cleanup methods with process listeners in Next.js serverless context
// Prisma client handles its connection lifecycle.
