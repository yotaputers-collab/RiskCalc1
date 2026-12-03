import { ToolResult } from './tool-orchestration.types';

export interface SynthesisResult {
  estimate: any;
  confidence: number;
  provenance: string[];
}

export function synthesizeStep1(context: any, toolResults: ToolResult[]): SynthesisResult {
  const azureData = toolResults.find(r => r.provenance.some(p => p.startsWith('azure-ad')));
  const orgInfo = azureData?.data?.value?.[0];
  
  return {
    estimate: {
      industry: orgInfo?.description || 'Financial Services',
      organisationScope: 'Entire Organisation',
      assessmentPurpose: 'Business Email Compromise Risk',
      orgName: orgInfo?.displayName,
    },
    confidence: 90,
    provenance: toolResults.flatMap(r => r.provenance),
  };
}

export function synthesizeStep2(context: any, toolResults: ToolResult[]): SynthesisResult {
  // Step 2 is user-driven (scenario type, threat actor)
  return {
    estimate: context.userInput || {},
    confidence: 100,
    provenance: ['user-input'],
  };
}

export function synthesizeStep3(context: any, toolResults: ToolResult[]): SynthesisResult {
  // TEF estimation from SIEM + benchmarks + historical
  const siemData = toolResults.find(r => r.provenance.some(p => p.startsWith('siem')));
  const benchmarkData = toolResults.find(r => r.provenance.some(p => p.startsWith('benchmarks')));
  const historicalData = toolResults.find(r => r.provenance.some(p => p.startsWith('historical')));
  
  // Weighted combination (simplified)
  const siemTEF = siemData?.data?.threatEventFrequency || { min: 1, likely: 5, max: 20 };
  const benchmarkTEF = benchmarkData?.data?.tef || { min: 2, likely: 8, max: 30 };
  const historicalAvg = historicalData?.data?.reduce((sum: number, a: any) => sum + (a.simulation?.result?.ale || 0), 0) / 
                        (historicalData?.data?.length || 1) || 0;
  
  // Simple weighted average: 50% SIEM, 30% benchmark, 20% historical
  const min = Math.round(siemTEF.min * 0.5 + benchmarkTEF.min * 0.3 + (historicalAvg * 0.0001) * 0.2);
  const likely = Math.round(siemTEF.likely * 0.5 + benchmarkTEF.likely * 0.3 + (historicalAvg * 0.0001) * 0.2);
  const max = Math.round(siemTEF.max * 0.5 + benchmarkTEF.max * 0.3 + (historicalAvg * 0.0001) * 0.2);
  
  return {
    estimate: { min, likely, max },
    confidence: Math.round((siemData?.confidence || 0) * 0.5 + (benchmarkData?.confidence || 0) * 0.3 + 70 * 0.2),
    provenance: toolResults.flatMap(r => r.provenance),
  };
}

export function synthesizeStep4(context: any, toolResults: ToolResult[]): SynthesisResult {
  // Vulnerability from VAPT + benchmarks
  const vaptData = toolResults.find(r => r.provenance.some(p => p.startsWith('vapt')));
  const benchmarkData = toolResults.find(r => r.provenance.some(p => p.startsWith('benchmarks')));
  
  const vaptVuln = vaptData?.data?.avgExploitability || 0.3; // 0-1
  const benchmarkVuln = benchmarkData?.data?.vulnerability || 0.4;
  
  // Apply user override constraint if exists
  let vulnerability = vaptVuln * 0.6 + benchmarkVuln * 0.4;
  if (context.userOverrides?.[4]?.vulnerabilityLikely) {
    vulnerability = context.userOverrides[4].vulnerabilityLikely / 100;
  }
  
  return {
    estimate: {
      threatCapability: vaptData?.data?.maxThreatCapability || 'MEDIUM',
      min: Math.max(0, Math.round((vulnerability - 0.15) * 100)),
      likely: Math.round(vulnerability * 100),
      max: Math.min(100, Math.round((vulnerability + 0.15) * 100)),
    },
    confidence: Math.round((vaptData?.confidence || 0) * 0.6 + (benchmarkData?.confidence || 0) * 0.4),
    provenance: toolResults.flatMap(r => r.provenance),
  };
}

export function synthesizeStep5(context: any, toolResults: ToolResult[]): SynthesisResult {
  // Loss magnitude from benchmarks + historical
  const benchmarkData = toolResults.find(r => r.provenance.some(p => p.startsWith('benchmarks')));
  const historicalData = toolResults.find(r => r.provenance.some(p => p.startsWith('historical')));
  
  const benchmarkLoss = benchmarkData?.data?.lossMagnitude || { min: 1000000, likely: 10000000, max: 100000000 };
  const historicalAvg = historicalData?.data?.reduce((sum: number, a: any) => sum + (a.simulation?.result?.ale || 0), 0) / 
                        (historicalData?.data?.length || 1) || benchmarkLoss.likely;
  
  let loss = benchmarkLoss.likely * 0.7 + historicalAvg * 0.3;
  if (context.userOverrides?.[5]?.lossMagnitudeLikely) {
    loss = context.userOverrides[5].lossMagnitudeLikely;
  }
  
  return {
    estimate: {
      lossEventType: 'BUSINESS_INTERRUPTION',
      min: Math.round(loss * 0.3),
      likely: Math.round(loss),
      max: Math.round(loss * 5),
    },
    confidence: Math.round((benchmarkData?.confidence || 0) * 0.7 + 80 * 0.3),
    provenance: toolResults.flatMap(r => r.provenance),
  };
}

export function synthesizeStep6(context: any, toolResults: ToolResult[]): SynthesisResult {
  // Controls from Azure AD (MFA status) + historical effectiveness
  const azureData = toolResults.find(r => r.provenance.some(p => p.startsWith('azure-ad')));
  const historicalData = toolResults.find(r => r.provenance.some(p => p.startsWith('historical')));
  
  const mfaEnabled = azureData?.data?.value?.some((g: any) => g.displayName?.includes('MFA')) || false;
  const controlEffectiveness = historicalData?.data?.controlEffectiveness || {
    mfaEnabled: 0.5, emailFiltering: 0.3, edrEnabled: 0.4, dlpEnabled: 0.3, sandboxing: 0.2, zeroTrust: 0.6,
  };
  
  // Apply user overrides
  const controls = {
    mfaEnabled: context.userOverrides?.[6]?.mfaEnabled ?? mfaEnabled,
    emailFiltering: context.userOverrides?.[6]?.emailFiltering ?? false,
    edrEnabled: context.userOverrides?.[6]?.edrEnabled ?? false,
    dlpEnabled: context.userOverrides?.[6]?.dlpEnabled ?? false,
    sandboxing: context.userOverrides?.[6]?.sandboxing ?? false,
    zeroTrust: context.userOverrides?.[6]?.zeroTrust ?? false,
    simulationIterations: context.userOverrides?.[6]?.simulationIterations ?? 1000,
  };
  
  return {
    estimate: controls,
    confidence: 85,
    provenance: toolResults.flatMap(r => r.provenance),
  };
}

export const SYNTHESIS_FNS: Record<number, (context: any, results: ToolResult[]) => SynthesisResult> = {
  1: synthesizeStep1,
  2: synthesizeStep2,
  3: synthesizeStep3,
  4: synthesizeStep4,
  5: synthesizeStep5,
  6: synthesizeStep6,
};