import { ToolOrchestrationService } from './tool-orchestration.service';
import { AgentTool, ToolResult, AssessmentContext } from './tool-orchestration.types';
import { AzureADAuth, SIEMVAPTAuth, BenchmarkAuth, AzureADConfig, SIConfig, BenchmarkConfig } from './tool-orchestration.auth';
import { ToolCache, toolCache } from './tool-orchestration.cache';

export function registerAllTools(
  service: ToolOrchestrationService,
  config: {
    azureAD: AzureADConfig;
    siem: SIConfig;
    vapt: SIConfig;
    benchmarks: BenchmarkConfig;
    historical: {};
  }
): void {
  // Azure AD: org structure, MFA status, roles
  const azureAuth = new AzureADAuth(config.azureAD);
  service.registerTool({
    name: 'azure-ad.org-structure',
    description: 'Fetch org structure, users, MFA status, roles from Azure AD',
    invoke: async (params: { orgId: string }, context: AssessmentContext) => {
      const cached = await toolCache.get('azure-ad', context.orgId);
      if (cached) return { data: cached, confidence: 95, provenance: ['azure-ad:cached'], timestamp: new Date() };
      
      const headers = await azureAuth.getHeaders();
      const response = await fetch(`https://graph.microsoft.com/v1.0/groups?$filter=startswith(displayName,'${context.orgId}')`, { headers });
      const data = await response.json();
      
      await toolCache.set('azure-ad', context.orgId, data, ToolCache.DEFAULT_TTLS['azure-ad']);
      return { data, confidence: 95, provenance: ['azure-ad:graph'], timestamp: new Date() };
    },
    estimateConfidence: () => 95,
  });
  
  // SIEM: threat event frequency, attack patterns
  const siemAuth = new SIEMVAPTAuth(config.siem);
  service.registerTool({
    name: 'siem.threat-frequency',
    description: 'Query SIEM for threat event frequency by scenario type',
    invoke: async (params: { scenarioType: string; timeRangeDays: number }, context: AssessmentContext) => {
      const cached = await toolCache.get('siem', context.orgId);
      if (cached) return { data: cached, confidence: 80, provenance: ['siem:cached'], timestamp: new Date() };
      
      const headers = await siemAuth.getHeaders();
      const response = await fetch(`${config.siem.baseUrl}/api/events/frequency`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ scenarioType: params.scenarioType, days: params.timeRangeDays, orgId: context.orgId }),
      });
      const data = await response.json();
      
      await toolCache.set('siem', context.orgId, data, ToolCache.DEFAULT_TTLS.siem);
      return { data, confidence: 80, provenance: ['siem:api'], timestamp: new Date() };
    },
    estimateConfidence: () => 80,
  });
  
  // VAPT: vulnerabilities, CVSS, exploitability
  const vaptAuth = new SIEMVAPTAuth(config.vapt);
  service.registerTool({
    name: 'vapt.vulnerabilities',
    description: 'Fetch vulnerability findings and exploitability scores',
    invoke: async (params: { assetIds: string[] }, context: AssessmentContext) => {
      const cached = await toolCache.get('vapt', context.orgId);
      if (cached) return { data: cached, confidence: 85, provenance: ['vapt:cached'], timestamp: new Date() };
      
      const headers = await vaptAuth.getHeaders();
      const response = await fetch(`${config.vapt.baseUrl}/api/vulnerabilities`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ assetIds: params.assetIds, orgId: context.orgId }),
      });
      const data = await response.json();
      
      await toolCache.set('vapt', context.orgId, data, ToolCache.DEFAULT_TTLS.vapt);
      return { data, confidence: 85, provenance: ['vapt:api'], timestamp: new Date() };
    },
    estimateConfidence: () => 85,
  });
  
  // Benchmarks: FAIR-U, DBIR, CBN reference data
  const benchmarkAuth = new BenchmarkAuth();
  service.registerTool({
    name: 'benchmarks.fair-u',
    description: 'Fetch FAIR-U industry benchmarks for TEF/vulnerability/loss',
    invoke: async (params: { industry: string; scenarioType: string }, context: AssessmentContext) => {
      const cached = await toolCache.get('benchmarks', 'global');
      if (cached) return { data: cached, confidence: 75, provenance: ['benchmarks:cached'], timestamp: new Date() };
      
      const response = await fetch('https://api.fair-u.example.com/benchmarks', {
        method: 'POST',
        headers: await benchmarkAuth.getHeaders(),
        body: JSON.stringify({ industry: params.industry, scenarioType: params.scenarioType }),
      });
      const data = await response.json();
      
      await toolCache.set('benchmarks', 'global', data, ToolCache.DEFAULT_TTLS.benchmarks);
      return { data, confidence: 75, provenance: ['benchmarks:fair-u'], timestamp: new Date() };
    },
    estimateConfidence: () => 75,
  });
  
  // Historical: prior assessments, actual outcomes
  service.registerTool({
    name: 'historical.prior-assessments',
    description: 'Query DB for prior assessments and actual loss outcomes',
    invoke: async (params: { orgId: string; scenarioType?: string }, context: AssessmentContext) => {
      // Real-time DB query - no cache
      const prisma = (await import('@/services/prisma.service')).prisma;
      const assessments = await prisma.riskAssessment.findMany({
        where: { orgId: context.orgId, status: 'COMPLETED' },
        include: { simulation: true },
        orderBy: { updatedAt: 'desc' },
        take: 20,
      });
      
      return {
        data: assessments,
        confidence: 90,
        provenance: ['historical:prisma'],
        timestamp: new Date(),
      };
    },
    estimateConfidence: () => 90,
  });
}