import { ToolOrchestrationService } from '../tool-orchestration.service';
import { describe, it, expect } from 'vitest';
import { AssessmentContext } from '../../tool-orchestration.types';

describe('ToolOrchestrationService', () => {
  it('should register tools and invoke them', async () => {
    const service = new ToolOrchestrationService();
    
    service.registerTool({
      name: 'test.tool',
      description: 'Test tool',
      invoke: async () => ({ data: 'result', confidence: 90, provenance: ['test'], timestamp: new Date() }),
      estimateConfidence: () => 90,
    });
    
    const context: AssessmentContext = {
      assessmentId: 'a1',
      orgId: 'o1',
      userId: 'u1',
      currentStep: 1,
      approvedSteps: {},
      userOverrides: {},
      orgMemory: {
        avgActualLoss: 0,
        controlEffectiveness: {},
        priorAssessments: [],
      },
    };

    const result = await service.invoke('test.tool', {}, context);
    
    expect(result.data).toBe('result');
    expect(result.confidence).toBe(90);
  });
  
  it('should throw for unknown tool', async () => {
    const service = new ToolOrchestrationService();
    
    const context: AssessmentContext = {
      assessmentId: 'a1',
      orgId: 'o1',
      userId: 'u1',
      currentStep: 1,
      approvedSteps: {},
      userOverrides: {},
      orgMemory: {
        avgActualLoss: 0,
        controlEffectiveness: {},
        priorAssessments: [],
      },
    };

    await expect(service.invoke('unknown.tool', {}, context))
      .rejects.toThrow('Tool not found: unknown.tool');
  });
});