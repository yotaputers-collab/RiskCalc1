// Data Source Service for security telemetry
// Integrates with internal data sources (SIEM, VAPT tools)

export interface SecurityIncident {
  id: string;
  timestamp: string;
  source: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  category: string;
  affectedSystems: string[];
  details: string;
}

export interface VAPTScanResult {
  scanId: string;
  vulnerabilities: Array<{
    id: string;
    severity: 'low' | 'medium' | 'high' | 'critical';
    type: string;
    description: string;
    status: 'detected' | 'patched';
    remediation: string;
  }>;
}

export class DataSourceService {
  private static sources: Map<string, any> = new Map();

  // Register a data source connection
  async registerSource(source: { type: string; config: any; enabled: boolean }) {
    // In production, this would store source configuration in database
    // For now, just store in memory
    this.sources.set(source.type, source);
    return { success: true };
  }

  // Fetch incidents from SIEM
  async fetchIncidents(sourceType: string): Promise<SecurityIncident[]> {
    // In production, this would query actual SIEM API
    // For demo, return mock data
    if (sourceType === 'siem') {
      return [
        {
          id: 'INC-2024-001',
          timestamp: '2024-01-15T10:30:00Z',
          source: 'SIEM',
          severity: 'high',
          category: 'Phishing',
          affectedSystems: ['Email', 'Web'],
          details: 'Phishing email with malicious attachment detected',
        },
        {
          id: 'INC-2024-002',
          timestamp: '2024-02-22T14:45:00Z',
          source: 'SIEM',
          severity: 'critical',
          category: 'Credential Theft',
          affectedSystems: ['Domain', 'Email'],
          details: 'Credential harvesting campaign detected',
        },
      ];
    }
    return [];
  }

  // Fetch VAPT scan results
  async fetchVAPTResults(scanId: string): Promise<VAPTScanResult[]> {
    // In production, this would query actual VAPT tool API
    // For demo, return mock data
    if (scanId) {
      return [
        {
          scanId,
          vulnerabilities: [
            {
              id: 'VULN-001',
              severity: 'critical',
              type: 'Misconfiguration',
              description: 'SMTP relay open relay vulnerability',
              status: 'detected',
              remediation: 'Disable open relay, implement strict SPF/DKIM/DMARC',
            },
            {
              id: 'VULN-002',
              severity: 'high',
              type: 'Missing MFA',
              description: 'Administrative accounts without MFA',
              status: 'detected',
              remediation: 'Implement mandatory MFA for all administrative accounts',
            },
            {
              id: 'VULN-003',
              severity: 'high',
              type: 'Weak Encryption',
              description: 'TLS 1.0/1.1 enabled on legacy systems',
              status: 'detected',
              remediation: 'Upgrade to TLS 1.2+ minimum',
            },
            {
              id: 'VULN-004',
              severity: 'medium',
              type: 'Missing DLP',
              description: 'Email content not monitored for sensitive data',
              status: 'detected',
              remediation: 'Implement DLP controls for sensitive data',
            },
          ],
        },
      ];
    }
    return [];
  }

  async getLatestSourceType(): Promise<string> {
    const sources = Array.from(this.sources.keys());
    return sources[0] || 'siem';
  }
}

export const dataSourceService = new DataSourceService();
