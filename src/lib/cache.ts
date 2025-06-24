// src/lib/cache.ts - Enhanced Redis cache implementation with patterns

import { redis } from './redis';
import { Prisma } from '@prisma/client';

export interface CacheOptions {
  ttl?: number; // Time to live in seconds
  prefix?: string;
  compress?: boolean;
}

export interface CacheStats {
  hits: number;
  misses: number;
  errors: number;
  lastReset: Date;
}

class CacheManager {
  private stats: CacheStats = {
    hits: 0,
    misses: 0,
    errors: 0,
    lastReset: new Date()
  };

  private readonly DEFAULT_TTL = 300; // 5 minutes
  private readonly MAX_KEY_LENGTH = 250;

  // Generate safe cache key
  private generateKey(key: string, prefix?: string): string {
    const fullKey = prefix ? `${prefix}:${key}` : key;
    
    // Ensure key doesn't exceed Redis key length limits
    if (fullKey.length > this.MAX_KEY_LENGTH) {
      // Hash long keys
      const crypto = require('crypto');
      const hash = crypto.createHash('sha256').update(fullKey).digest('hex');
      return `${prefix || 'hashed'}:${hash}`;
    }
    
    return fullKey;
  }

  // Serialize value for storage
  private serialize(value: any): string {
    return JSON.stringify(value, (key, val) => {
      // Handle BigInt serialization
      if (typeof val === 'bigint') {
        return val.toString();
      }
      // Handle Date serialization
      if (val instanceof Date) {
        return { __type: 'Date', value: val.toISOString() };
      }
      // Handle Decimal serialization (Prisma)
      if (val && typeof val === 'object' && val.constructor.name === 'Decimal') {
        return { __type: 'Decimal', value: val.toString() };
      }
      return val;
    });
  }

  // Deserialize value from storage
  private deserialize<T>(data: string): T {
    return JSON.parse(data, (key, val) => {
      if (val && typeof val === 'object') {
        // Handle Date deserialization
        if (val.__type === 'Date') {
          return new Date(val.value);
        }
        // Handle Decimal deserialization
        if (val.__type === 'Decimal') {
          return new Prisma.Decimal(val.value);
        }
      }
      return val;
    });
  }

  // Get value from cache
  async get<T>(key: string, options?: CacheOptions): Promise<T | null> {
    if (!redis) {
      return null;
    }
    try {
      const cacheKey = this.generateKey(key, options?.prefix);
      const data = await redis.get(cacheKey);
      
      if (data) {
        this.stats.hits++;
        return this.deserialize<T>(data);
      }
      
      this.stats.misses++;
      return null;
    } catch (error) {
      this.stats.errors++;
      console.error('Cache get error:', error);
      return null;
    }
  }

  // Set value in cache
  async set(key: string, value: any, options?: CacheOptions): Promise<void> {
    if (!redis) {
      return;
    }
    try {
      const cacheKey = this.generateKey(key, options?.prefix);
      const ttl = options?.ttl || this.DEFAULT_TTL;
      const data = this.serialize(value);
      
      if (ttl > 0) {
        await redis.setex(cacheKey, ttl, data);
      } else {
        await redis.set(cacheKey, data);
      }
    } catch (error) {
      this.stats.errors++;
      console.error('Cache set error:', error);
    }
  }

  // Delete value from cache
  async del(key: string, options?: CacheOptions): Promise<void> {
    if (!redis) {
      return;
    }
    try {
      const cacheKey = this.generateKey(key, options?.prefix);
      await redis.del(cacheKey);
    } catch (error) {
      this.stats.errors++;
      console.error('Cache del error:', error);
    }
  }

  // Delete multiple keys matching a pattern
  async invalidatePattern(pattern: string): Promise<number> {
    if (!redis) {
      return 0;
    }
    try {
      const keys = await redis.keys(pattern);
      if (keys.length > 0) {
        return await redis.del(...keys);
      }
      return 0;
    } catch (error) {
      this.stats.errors++;
      console.error('Cache invalidate pattern error:', error);
      return 0;
    }
  }

  // Get or set cache (cache-aside pattern)
  async getOrSet<T>(
    key: string,
    factory: () => Promise<T>,
    options?: CacheOptions
  ): Promise<T> {
    // Try to get from cache first
    const cached = await this.get<T>(key, options);
    if (cached !== null) {
      return cached;
    }

    // Generate fresh value
    const value = await factory();
    
    // Store in cache
    await this.set(key, value, options);
    
    return value;
  }

  // Increment counter
  async incr(key: string, amount: number = 1): Promise<number> {
    if (!redis) {
      return 0;
    }
    try {
      if (amount === 1) {
        return await redis.incr(key);
      }
      return await redis.incrby(key, amount);
    } catch (error) {
      this.stats.errors++;
      console.error('Cache incr error:', error);
      return 0;
    }
  }

  // Decrement counter
  async decr(key: string, amount: number = 1): Promise<number> {
    if (!redis) {
      return 0;
    }
    try {
      if (amount === 1) {
        return await redis.decr(key);
      }
      return await redis.decrby(key, amount);
    } catch (error) {
      this.stats.errors++;
      console.error('Cache decr error:', error);
      return 0;
    }
  }

  // Set with expiration
  async setex(key: string, ttl: number, value: any): Promise<void> {
    await this.set(key, value, { ttl });
  }

  // Check if key exists
  async exists(key: string, options?: CacheOptions): Promise<boolean> {
    if (!redis) {
      return false;
    }
    try {
      const cacheKey = this.generateKey(key, options?.prefix);
      return (await redis.exists(cacheKey)) === 1;
    } catch (error) {
      this.stats.errors++;
      console.error('Cache exists error:', error);
      return false;
    }
  }

  // Get remaining TTL
  async ttl(key: string, options?: CacheOptions): Promise<number> {
    if (!redis) {
      return -1;
    }
    try {
      const cacheKey = this.generateKey(key, options?.prefix);
      return await redis.ttl(cacheKey);
    } catch (error) {
      this.stats.errors++;
      console.error('Cache ttl error:', error);
      return -1;
    }
  }

  // Batch get multiple keys
  async mget<T>(keys: string[], options?: CacheOptions): Promise<(T | null)[]> {
    if (!redis) {
      return keys.map(() => null);
    }
    try {
      const cacheKeys = keys.map(key => this.generateKey(key, options?.prefix));
      const values = await redis.mget(...cacheKeys);
      
      return values.map(value => {
        if (value) {
          this.stats.hits++;
          return this.deserialize<T>(value);
        }
        this.stats.misses++;
        return null;
      });
    } catch (error) {
      this.stats.errors++;
      console.error('Cache mget error:', error);
      return keys.map(() => null);
    }
  }

  // Batch set multiple keys
  async mset(items: Record<string, any>, options?: CacheOptions): Promise<void> {
    if (!redis) {
      return;
    }
    try {
      const pipeline = redis.pipeline();
      const ttl = options?.ttl || this.DEFAULT_TTL;
      
      for (const [key, value] of Object.entries(items)) {
        const cacheKey = this.generateKey(key, options?.prefix);
        const data = this.serialize(value);
        
        if (ttl > 0) {
          pipeline.setex(cacheKey, ttl, data);
        } else {
          pipeline.set(cacheKey, data);
        }
      }
      
      await pipeline.exec();
    } catch (error) {
      this.stats.errors++;
      console.error('Cache mset error:', error);
    }
  }

  // Clear all cache (use with caution)
  async flush(): Promise<void> {
    if (!redis) {
      return;
    }
    try {
      await redis.flushdb();
      this.resetStats();
    } catch (error) {
      this.stats.errors++;
      console.error('Cache flush error:', error);
    }
  }

  // Get cache statistics
  getStats(): CacheStats {
    return { ...this.stats };
  }

  // Reset statistics
  resetStats(): void {
    this.stats = {
      hits: 0,
      misses: 0,
      errors: 0,
      lastReset: new Date()
    };
  }

  // Cache warming utility
  async warm(keys: string[], factory: (key: string) => Promise<any>, options?: CacheOptions): Promise<void> {
    if (!redis) {
      return;
    }
    const promises = keys.map(async (key) => {
      const value = await factory(key);
      if (value !== null && value !== undefined) {
        await this.set(key, value, options);
      }
    });
    
    await Promise.all(promises);
  }
}

// Export singleton instance
export const cache = new CacheManager();

// Specialized cache utilities
export const cacheUtils = {
  // Campaign cache helpers
  campaign: {
    key: (id: string) => `campaign:${id}`,
    listKey: (filters?: any) => `campaigns:list:${JSON.stringify(filters || {})}`,
    statsKey: (id: string) => `campaign:${id}:stats`,
    ttl: 300, // 5 minutes
    
    async invalidate(id: string): Promise<void> {
      await Promise.all([
        cache.del(this.key(id)),
        cache.del(this.statsKey(id)),
        cache.invalidatePattern('campaigns:list:*')
      ]);
    }
  },

  // User cache helpers
  user: {
    key: (id: string) => `user:${id}`,
    emailKey: (email: string) => `user:email:${email}`,
    statsKey: (id: string) => `user:${id}:stats`,
    sessionKey: (id: string) => `user:${id}:session`,
    ttl: 300, // 5 minutes
    
    async invalidate(id: string, email?: string): Promise<void> {
      await Promise.all([
        cache.del(this.key(id)),
        cache.del(this.statsKey(id)),
        email && cache.del(this.emailKey(email)),
        cache.invalidatePattern(`user:${id}:*`)
      ].filter(Boolean));
    }
  },

  // Donation cache helpers
  donation: {
    key: (id: string) => `donation:${id}`,
    campaignKey: (campaignId: string) => `campaign:${campaignId}:donations`,
    userKey: (userId: string) => `user:${userId}:donations`,
    ttl: 60, // 1 minute for real-time updates
    
    async invalidate(id: string, campaignId?: string, userId?: string): Promise<void> {
      await Promise.all([
        cache.del(this.key(id)),
        campaignId && cache.del(this.campaignKey(campaignId)),
        userId && cache.del(this.userKey(userId)),
        campaignId && cache.del(cacheUtils.campaign.statsKey(campaignId))
      ].filter(Boolean));
    }
  },

  // FX rate cache helpers
  fxRate: {
    key: (from: string, to: string) => `fx:${from}:${to}`,
    allKey: () => 'fx:rates:all',
    ttl: 900, // 15 minutes
    
    async invalidateAll(): Promise<void> {
      await cache.invalidatePattern('fx:*');
    }
  },

  // Session cache helpers
  session: {
    key: (sessionId: string) => `session:${sessionId}`,
    userKey: (userId: string) => `user:${userId}:sessions`,
    ttl: 3600, // 1 hour
    
    async invalidate(sessionId: string, userId?: string): Promise<void> {
      await Promise.all([
        cache.del(this.key(sessionId)),
        userId && cache.del(this.userKey(userId))
      ].filter(Boolean));
    }
  }
};
