interface CacheEntry {
  data: any;
  expiresAt: number;
}

export class ToolCache {
  private cache = new Map<string, CacheEntry>();

  private makeKey(vendor: string, orgId: string): string {
    return `${vendor}:${orgId}`;
  }

  async get(vendor: string, orgId: string): Promise<any | null> {
    const entry = this.cache.get(this.makeKey(vendor, orgId));
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
      this.cache.delete(this.makeKey(vendor, orgId));
      return null;
    }
    return entry.data;
  }

  async set(vendor: string, orgId: string, data: any, ttlMs: number): Promise<void> {
    this.cache.set(this.makeKey(vendor, orgId), {
      data,
      expiresAt: Date.now() + ttlMs,
    });
  }

  async invalidate(vendor: string, orgId: string): Promise<void> {
    this.cache.delete(this.makeKey(vendor, orgId));
  }

  // Default TTLs per vendor (ms)
  static readonly DEFAULT_TTLS = {
    'azure-ad': 10 * 60 * 1000,      // 10 min
    'siem': 60 * 60 * 1000,          // 1 hour
    'vapt': 4 * 60 * 60 * 1000,      // 4 hours
    'benchmarks': 24 * 60 * 60 * 1000, // 24 hours (static)
    'historical': 0,                  // no cache, real-time
  } as const;
}

export const toolCache = new ToolCache();
