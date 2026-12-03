export interface AuthProvider {
  getHeaders(): Promise<Record<string, string>>;
  getAccessToken?(scope: string): Promise<string>;
}

export interface AzureADConfig {
  clientId: string;
  clientSecret: string;
  tenantId: string;
}

export interface SIConfig {
  apiKey: string;
  baseUrl: string;
}

export interface BenchmarkConfig {
  // Benchmarks (FAIR-U, DBIR, CBN) are publicly accessible; no auth needed
}

export class AzureADAuth implements AuthProvider {
  private tokenCache: { token: string; expiresAt: number } | null = null;

  constructor(private config: AzureADConfig) {}

  async getAccessToken(scope: string): Promise<string> {
    if (this.tokenCache && this.tokenCache.expiresAt > Date.now() + 60000) {
      return this.tokenCache.token;
    }

    const response = await fetch(
      `https://login.microsoftonline.com/${this.config.tenantId}/oauth2/v2.0/token`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: this.config.clientId,
          client_secret: this.config.clientSecret,
          scope,
          grant_type: 'client_credentials',
        }),
      }
    );

    if (!response.ok) {
      throw new Error(`Azure AD token request failed: ${response.status}`);
    }

    const data = await response.json();
    this.tokenCache = {
      token: data.access_token,
      expiresAt: Date.now() + (data.expires_in - 60) * 1000,
    };
    return data.access_token;
  }

  async getHeaders(): Promise<Record<string, string>> {
    const token = await this.getAccessToken('https://graph.microsoft.com/.default');
    return { Authorization: `Bearer ${token}` };
  }
}

export class SIEMVAPTAuth implements AuthProvider {
  constructor(private config: SIConfig) {}

  async getHeaders(): Promise<Record<string, string>> {
    return {
      Authorization: `Bearer ${this.config.apiKey}`,
      'Content-Type': 'application/json',
    };
  }
}

export class BenchmarkAuth implements AuthProvider {
  async getHeaders(): Promise<Record<string, string>> {
    return { 'Content-Type': 'application/json' };
  }
}
