export interface AgentJobState {
  id: string;
  assessmentId: string;
  orgId: string;
  userId: string;
  status: 'RUNNING' | 'AWAITING_REVIEW' | 'COMPLETED' | 'FAILED';
  currentStep: number;
  workingMemory: any;
  contradictions?: any[];
  approvedSteps: Record<number, { value: any; provenance: string[]; timestamp: Date }>;
  userOverrides: Record<number, any>;
  orgMemory: {
    avgActualLoss: number;
    controlEffectiveness: Record<string, number>;
    priorAssessments: any[];
  };
}
