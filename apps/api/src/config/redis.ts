import { Redis } from "ioredis";
import { env } from "./env.js";

class CacheStore {
  private client: Redis | null = null;
  private memory = new Map<string, { value: string; expiresAt: number }>();
  private connected = false;

  constructor() {
    if (env.REDIS_URL && env.NODE_ENV !== "test") {
      try {
        this.client = new Redis(env.REDIS_URL, {
          lazyConnect: true,
          maxRetriesPerRequest: 1,
          enableOfflineQueue: false,
          retryStrategy: (times) => (times > 3 ? null : Math.min(times * 200, 1000)),
        });
        this.client.on("ready", () => {
          this.connected = true;
        });
        this.client.on("error", () => {
          this.connected = false;
        });
        this.client.connect().catch(() => {
          this.connected = false;
        });
      } catch {
        this.client = null;
      }
    }
  }

  public isRedisReady(): boolean {
    return this.connected && this.client?.status === "ready";
  }

  public async get(key: string): Promise<string | null> {
    if (this.isRedisReady() && this.client) {
      try {
        return await this.client.get(key);
      } catch {
        // fallback to memory
      }
    }
    const item = this.memory.get(key);
    if (!item) return null;
    if (item.expiresAt < Date.now()) {
      this.memory.delete(key);
      return null;
    }
    return item.value;
  }

  public async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (this.isRedisReady() && this.client) {
      try {
        await this.client.set(key, value, "EX", ttlSeconds);
        return;
      } catch {
        // fallback to memory
      }
    }
    this.memory.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  public async del(key: string): Promise<void> {
    if (this.isRedisReady() && this.client) {
      try {
        await this.client.del(key);
      } catch {
        // ignore
      }
    }
    this.memory.delete(key);
  }

  public async incrWithExpiry(key: string, ttlSeconds: number): Promise<number> {
    if (this.isRedisReady() && this.client) {
      try {
        const count = await this.client.incr(key);
        if (count === 1) {
          await this.client.expire(key, ttlSeconds);
        }
        return count;
      } catch {
        // fallback to memory
      }
    }
    const existing = this.memory.get(key);
    const now = Date.now();
    if (!existing || existing.expiresAt < now) {
      this.memory.set(key, { value: "1", expiresAt: now + ttlSeconds * 1000 });
      return 1;
    }
    const next = Number(existing.value) + 1;
    this.memory.set(key, { value: String(next), expiresAt: existing.expiresAt });
    return next;
  }

  public async ping(): Promise<"redis" | "memory"> {
    if (this.isRedisReady() && this.client) {
      try {
        await this.client.ping();
        return "redis";
      } catch {
        return "memory";
      }
    }
    return "memory";
  }

  public async close(): Promise<void> {
    if (this.client) {
      await this.client.quit().catch(() => undefined);
    }
  }
}

export const cache = new CacheStore();
