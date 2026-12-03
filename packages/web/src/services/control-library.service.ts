// ============================================================================
// Control Library Service
// Defines FAIR-compliant control reduction factors (0-1 scale)
// ============================================================================

export interface ControlDefinition {
  id: string;
  name: string;
  description: string;
  category: 'preventive' | 'detective' | 'corrective' | 'deterrent' | 'recovery' | 'compensating';
  tefReductionFactor: number; // 0-1 (applied to Threat Event Frequency)
  vulnerabilityReductionFactor: number; // 0-1 (applied to Vulnerability probability)
  lossMagnitudeReductionFactor: number; // 0-1 (applied to Loss Magnitude)
  confidence: 'high' | 'medium' | 'low';
  source: string[];
  implementationCost: 'low' | 'medium' | 'high';
  maturityLevel: 1 | 2 | 3 | 4 | 5; // CMMI-like maturity
  tags: string[];
}

// ============================================================================
// Control Library - Pre-defined controls with FAIR reduction factors
// ============================================================================

export const CONTROL_LIBRARY: ControlDefinition[] = [
  {
    id: 'mfa',
    name: 'Multi-Factor Authentication (MFA)',
    description: 'Requires two or more authentication factors to verify user identity',
    category: 'preventive',
    tefReductionFactor: 0.15,
    vulnerabilityReductionFactor: 0.70,
    lossMagnitudeReductionFactor: 0.10,
    confidence: 'high',
    source: ['NIST SP 800-63B', 'Microsoft Security Intelligence Report 2023', 'Verizon DBIR 2024'],
    implementationCost: 'low',
    maturityLevel: 5,
    tags: ['identity', 'access-control', 'authentication', 'credential-theft'],
  },
  {
    id: 'email-filtering',
    name: 'Advanced Email Security & Filtering',
    description: 'AI-powered email security with sandboxing, URL rewriting, and attachment analysis',
    category: 'preventive',
    tefReductionFactor: 0.25,
    vulnerabilityReductionFactor: 0.60,
    lossMagnitudeReductionFactor: 0.15,
    confidence: 'high',
    source: ['Gartner Email Security Market Guide 2024', 'Proofpoint State of the Phish 2024'],
    implementationCost: 'medium',
    maturityLevel: 4,
    tags: ['email', 'phishing', 'malware', 'prevention'],
  },
  {
    id: 'edr',
    name: 'Endpoint Detection & Response (EDR)',
    description: 'Real-time endpoint monitoring with behavioral analysis and automated response',
    category: 'detective',
    tefReductionFactor: 0.10,
    vulnerabilityReductionFactor: 0.40,
    lossMagnitudeReductionFactor: 0.30,
    confidence: 'high',
    source: ['MITRE ATT&CK Evaluations', 'Gartner Endpoint Protection Magic Quadrant 2024'],
    implementationCost: 'medium',
    maturityLevel: 4,
    tags: ['endpoint', 'detection', 'response', 'malware'],
  },
  {
    id: 'dlp',
    name: 'Data Loss Prevention (DLP)',
    description: 'Content-aware data protection across endpoints, network, and cloud',
    category: 'preventive',
    tefReductionFactor: 0.05,
    vulnerabilityReductionFactor: 0.35,
    lossMagnitudeReductionFactor: 0.60,
    confidence: 'medium',
    source: ['Gartner DLP Magic Quadrant 2024', 'FAIR Institute Control Framework'],
    implementationCost: 'high',
    maturityLevel: 3,
    tags: ['data-protection', 'exfiltration', 'compliance'],
  },
  {
    id: 'sandboxing',
    name: 'Advanced Sandboxing & Malware Analysis',
    description: 'Automated dynamic analysis of suspicious files and URLs in isolated environments',
    category: 'detective',
    tefReductionFactor: 0.10,
    vulnerabilityReductionFactor: 0.45,
    lossMagnitudeReductionFactor: 0.20,
    confidence: 'medium',
    source: ['NIST SP 800-115', 'FireEye Mandiant Threat Intelligence'],
    implementationCost: 'medium',
    maturityLevel: 3,
    tags: ['malware', 'analysis', 'sandbox', 'dynamic-analysis'],
  },
  {
    id: 'zero-trust',
    name: 'Zero Trust Architecture',
    description: 'Never trust, always verify - network segmentation, continuous verification, least privilege',
    category: 'preventive',
    tefReductionFactor: 0.30,
    vulnerabilityReductionFactor: 0.50,
    lossMagnitudeReductionFactor: 0.40,
    confidence: 'high',
    source: ['NIST SP 800-207', 'CISA Zero Trust Maturity Model', 'Forrester Zero Trust eXtended'],
    implementationCost: 'high',
    maturityLevel: 4,
    tags: ['architecture', 'network', 'segmentation', 'least-privilege'],
  },
  {
    id: 'waf',
    name: 'Web Application Firewall (WAF)',
    description: 'Protects web applications from OWASP Top 10 and application-layer attacks',
    category: 'preventive',
    tefReductionFactor: 0.20,
    vulnerabilityReductionFactor: 0.55,
    lossMagnitudeReductionFactor: 0.15,
    confidence: 'high',
    source: ['OWASP Top 10 2021', 'Gartner WAF Magic Quadrant 2024'],
    implementationCost: 'medium',
    maturityLevel: 4,
    tags: ['web-application', 'owasp', 'api-security'],
  },
  {
    id: 'network-segmentation',
    name: 'Network Segmentation & Micro-segmentation',
    description: 'Isolates critical assets and limits lateral movement',
    category: 'preventive',
    tefReductionFactor: 0.15,
    vulnerabilityReductionFactor: 0.40,
    lossMagnitudeReductionFactor: 0.35,
    confidence: 'high',
    source: ['NIST SP 800-125B', 'PCI DSS Requirement 1'],
    implementationCost: 'high',
    maturityLevel: 4,
    tags: ['network', 'segmentation', 'lateral-movement', 'containment'],
  },
  {
    id: 'security-awareness',
    name: 'Security Awareness Training & Phishing Simulation',
    description: 'Regular training with simulated phishing campaigns',
    category: 'deterrent',
    tefReductionFactor: 0.10,
    vulnerabilityReductionFactor: 0.50,
    lossMagnitudeReductionFactor: 0.05,
    confidence: 'medium',
    source: ['KnowBe4 Phishing Industry Benchmarking 2024', 'Verizon DBIR 2024 - Human Element'],
    implementationCost: 'low',
    maturityLevel: 4,
    tags: ['training', 'phishing', 'human-factor', 'awareness'],
  },
  {
    id: 'pam',
    name: 'Privileged Access Management (PAM)',
    description: 'Secures, manages, and monitors privileged accounts and access',
    category: 'preventive',
    tefReductionFactor: 0.20,
    vulnerabilityReductionFactor: 0.65,
    lossMagnitudeReductionFactor: 0.25,
    confidence: 'high',
    source: ['Gartner PAM Magic Quadrant 2024', 'NIST SP 800-53 AC-6'],
    implementationCost: 'medium',
    maturityLevel: 4,
    tags: ['privileged-access', 'insider-threat', 'credential-management'],
  },
  {
    id: 'backup-recovery',
    name: 'Immutable Backup & Disaster Recovery',
    description: 'Automated, immutable backups with tested recovery procedures',
    category: 'recovery',
    tefReductionFactor: 0.0,
    vulnerabilityReductionFactor: 0.0,
    lossMagnitudeReductionFactor: 0.70,
    confidence: 'high',
    source: ['NIST SP 800-34', 'Veeam Ransomware Trends Report 2024'],
    implementationCost: 'medium',
    maturityLevel: 5,
    tags: ['backup', 'recovery', 'ransomware', 'business-continuity'],
  },
  {
    id: 'siem',
    name: 'SIEM with SOAR Integration',
    description: 'Security Information and Event Management with Security Orchestration, Automation and Response',
    category: 'detective',
    tefReductionFactor: 0.05,
    vulnerabilityReductionFactor: 0.20,
    lossMagnitudeReductionFactor: 0.25,
    confidence: 'medium',
    source: ['Gartner SIEM Magic Quadrant 2024', 'MITRE ATT&CK Coverage'],
    implementationCost: 'high',
    maturityLevel: 3,
    tags: ['monitoring', 'detection', 'response', 'automation'],
  },
];

// ============================================================================
// Control Library Service Class
// ============================================================================

export class ControlLibraryService {
  private controls: Map<string, ControlDefinition>;

  constructor() {
    this.controls = new Map();
    CONTROL_LIBRARY.forEach(control => {
      this.controls.set(control.id, control);
    });
  }

  // Get all controls
  getAllControls(): ControlDefinition[] {
    return Array.from(this.controls.values());
  }

  // Get control by ID
  getControl(id: string): ControlDefinition | undefined {
    return this.controls.get(id);
  }

  // Get controls by category
  getControlsByCategory(category: ControlDefinition['category']): ControlDefinition[] {
    return Array.from(this.controls.values()).filter(c => c.category === category);
  }

  // Get controls by tag
  getControlsByTag(tag: string): ControlDefinition[] {
    return Array.from(this.controls.values()).filter(c => c.tags.includes(tag));
  }

  // Calculate combined reduction factors for a set of controls
  calculateCombinedReduction(controlIds: string[]): {
    tef: number;
    vulnerability: number;
    lossMagnitude: number;
  } {
    let tefReduction = 1;
    let vulnReduction = 1;
    let lossReduction = 1;

    controlIds.forEach(id => {
      const control = this.controls.get(id);
      if (control) {
        // Multiplicative reduction: (1 - factor) remaining
        tefReduction *= (1 - control.tefReductionFactor);
        vulnReduction *= (1 - control.vulnerabilityReductionFactor);
        lossReduction *= (1 - control.lossMagnitudeReductionFactor);
      }
    });

    return {
      tef: 1 - tefReduction,
      vulnerability: 1 - vulnReduction,
      lossMagnitude: 1 - lossReduction,
    };
  }

  // Get recommended controls for a scenario
  getRecommendedControls(scenarioType: string): ControlDefinition[] {
    const tagMap: Record<string, string[]> = {
      'CREDENTIAL_THEFT': ['identity', 'authentication', 'credential-theft', 'phishing'],
      'DATA_BREACH': ['data-protection', 'exfiltration', 'network', 'segmentation'],
      'FRAUD': ['transaction-monitoring', 'anomaly-detection', 'access-control'],
      'DISRUPTION': ['backup', 'recovery', 'business-continuity', 'redundancy'],
      'REPUTATIONAL': ['monitoring', 'detection', 'response', 'communication'],
    };

    const tags = tagMap[scenarioType] || [];
    const recommended = new Set<ControlDefinition>();

    tags.forEach(tag => {
      this.getControlsByTag(tag).forEach(c => recommended.add(c));
    });

    return Array.from(recommended);
  }

  // Get control maturity assessment
  getMaturityAssessment(controlIds: string[]): {
    averageMaturity: number;
    totalControls: number;
    byLevel: Record<number, number>;
  } {
    let total = 0;
    const byLevel: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };

    controlIds.forEach(id => {
      const control = this.controls.get(id);
      if (control) {
        total += control.maturityLevel;
        byLevel[control.maturityLevel]++;
      }
    });

    return {
      averageMaturity: controlIds.length > 0 ? total / controlIds.length : 0,
      totalControls: controlIds.length,
      byLevel,
    };
  }

  // Estimate implementation cost
  estimateImplementationCost(controlIds: string[]): {
    total: number;
    byCost: Record<string, number>;
  } {
    const costValues = { low: 1, medium: 3, high: 5 };
    let total = 0;
    const byCost = { low: 0, medium: 0, high: 0 };

    controlIds.forEach(id => {
      const control = this.controls.get(id);
      if (control) {
        total += costValues[control.implementationCost];
        byCost[control.implementationCost]++;
      }
    });

    return { total, byCost };
  }
}

// Singleton instance
export const controlLibraryService = new ControlLibraryService();

// ============================================================================
// Helper Functions
// ============================================================================

export function getControlReductionFactors(controls: Record<string, boolean>): {
  tef: number;
  vulnerability: number;
  lossMagnitude: number;
} {
  const enabledControls = Object.entries(controls)
    .filter(([_, enabled]) => enabled)
    .map(([id]) => id);
  
  return controlLibraryService.calculateCombinedReduction(enabledControls);
}

export function getControlRecommendations(scenarioType: string): ControlDefinition[] {
  return controlLibraryService.getRecommendedControls(scenarioType);
}