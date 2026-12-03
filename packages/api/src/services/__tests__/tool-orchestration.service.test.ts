import { ToolOrchestrationService } from '../tool-orchestration.service';

describe('ToolOrchestrationService', () => {
  it('should register tools and invoke them', async () => {
    const service = new ToolOrchestrationService();
    
    service.registerTool({
      name: 'test.tool',
      description: 'Test tool',
      invoke: async () => ({ data: 'result', confidence: 90, provenance: ['test'], timestamp: new Date() }),
      estimateConfidence: () => 90,
    });
    
    const result = await service.invoke('test.tool', {}, { assessmentId: 'a1', orgId: 'o1' });
    
    expect(result.data).toBe('result');
    expect(result.confidence).toBe(90);
  });
  
  it('should throw for unknown tool', async () => {
    const service = new ToolOrchestrationService();
    await expect(service.invoke('unknown.tool', {}, { assessmentId: 'a1', orgId: 'o1' }))
      .rejects.toThrow('Tool not found: unknown.tool');
  });
});