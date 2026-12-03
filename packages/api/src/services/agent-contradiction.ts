import { ToolResult } from './tool-orchestration.types';

export interface Contradiction {
  step: number;
  reason: string;
  severity: 'low' | 'medium' | 'high' | 'blocker';
  originalEstimate: any;
  newEstimate: any;
}

export function detectContradictions(
  approvedSteps: Record<number, { value: any; provenance: string[]; timestamp: Date }>,
  newStep: number,
  newEstimate: any
): Contradiction[] {
  const contradictions: Contradiction[] = [];

  // Map each step to the key fields that must be consistent
  const stepKeyFields: Record<number, string[]> = {
    1: ['industry'],
    2: ['scenarioType', 'threatActor'],
    3: ['tef'],
    4: ['threatCapability'],
    5: ['lossMagnitude'],
    6: ['controls'],
  };

  const newKeys = stepKeyFields[newStep] || [];

  for (const [approvedStep, approvedData] of Object.entries(approvedSteps)) {
    const approvedNum = parseInt(approvedStep, 10);
    if (approvedNum >= newStep) continue; // Only check prior steps

    const approvedKeys = stepKeyFields[approvedNum] || [];
    for (const key of newKeys) {
      if (approvedKeys.includes(key)) {
        const approvedValue = (approvedData.value as any)?.[key];
        if (approvedValue !== undefined) {
          const newValue = (newEstimate as any)?.[key];
          if (newValue !== undefined && newValue !== approvedValue) {
            contradictions.push({
              step: approvedNum,
              reason: `Step ${newStep} "${key}" contradicts prior approved step ${approvedNum} value: "${String(approvedValue)}" vs "${String(newValue)}"`,
              severity: 'blocker',
              originalEstimate: { [key]: approvedValue },
              newEstimate: { [key]: newValue },
            });
          }
        }
      }
    }

    // Also check for semantic contradictions: e.g., if step 3 min > max, or step 5 min > likely > max
    if (approvedNum === 3 && newStep === 5) {
      const approvedTEF = approvedData.value?.tef;
      const newTEF = newEstimate.tef;
      if (approvedTEF && newTEF) {
        if (newTEF.min > newTEF.likely || newTEF.likely > newTEF.max) {
          contradictions.push({
            step: approvedNum,
            reason: `Step 5 TEF violates temporal ordering (min ≤ likely ≤ max)`,
            severity: 'medium',
            originalEstimate: approvedData.value,
            newEstimate: { tef: newTEF },
          });
        }
      }
    }
  }

  return contradictions;
}

export function isMaterial(contradiction: Contradiction): boolean {
  return contradiction.severity === 'blocker' || contradiction.severity === 'high';
}
