export interface ToolResult {
  data: any;
  confidence: number;
  provenance: string[];
  timestamp: Date;
}

export interface AgentTool {
  name: string;
  description: string;
  invoke: (params: any, context: AssessmentContext) => Promise<ToolResult>;
  estimateConfidence: (context: AssessmentContext) => number;
}

export interface AssessmentContext {
  assessmentId: string;
  orgId: string;
  userId: string;
  currentStep: number;
  approvedSteps: Record<number, { value: any; provenance: string[]; timestamp: Date }>;
  userOverrides: Record<number, any>;
  orgMemory: {
    avgActualLoss: number;
    controlEffectiveness: Record<string, number>;
    priorAssessments: PriorAssessmentSummary[];
  };
}

export interface PriorAssessmentSummary {
  id: string;
  industry: string;
  scenarioType: string;
  actualLoss?: number;
  simulatedLoss: number;
  completedAt: Date;
}