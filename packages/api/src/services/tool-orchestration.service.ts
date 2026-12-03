import { AgentTool, ToolResult, AssessmentContext } from './tool-orchestration.types';

export class ToolOrchestrationService {
  private tools = new Map<string, AgentTool>();

  registerTool(tool: AgentTool): void {
    this.tools.set(tool.name, tool);
  }

  async invoke(toolName: string, params: any, context: AssessmentContext): Promise<ToolResult> {
    const tool = this.tools.get(toolName);
    if (!tool) {
      throw new Error(`Tool not found: ${toolName}`);
    }
    return tool.invoke(params, context);
  }

  async invokeAll(
    toolNames: string[],
    params: any,
    context: AssessmentContext
  ): Promise<ToolResult[]> {
    return Promise.all(toolNames.map((name) => this.invoke(name, params, context)));
  }
}
