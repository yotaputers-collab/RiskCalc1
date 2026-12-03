import { PrismaClient } from '@prisma/client';

export interface OrgMemoryContext {
  orgId: string;
  avgActualLoss: number;
  controlEffectiveness: Record<string, number>;
  priorAssessments: any[];
}

export async function getOrgMemory(prisma: PrismaClient, orgId: string): Promise<OrgMemoryContext> {
  const memory = await prisma.orgMemory.findUnique({ where: { orgId } });

  const memoryContext: OrgMemoryContext = {
    orgId,
    avgActualLoss: typeof memory?.avgActualLoss === 'number' ? memory.avgActualLoss : 0,
    controlEffectiveness: (memory?.controlEffectiveness as Record<string, number>) ?? {},
    priorAssessments: [],
  };

  return memoryContext;
}

export async function updateOrgMemory(
  prisma: PrismaClient,
  orgId: string,
  assessment: { avgActualLoss?: number; controlEffectiveness?: Record<string, number> }
): Promise<void> {
  const existing = await prisma.orgMemory.findUnique({ where: { orgId } });

  if (existing) {
    await prisma.orgMemory.update({
      where: { orgId },
      data: {
        avgActualLoss: assessment.avgActualLoss ?? existing.avgActualLoss,
        controlEffectiveness: { ...((existing.controlEffectiveness as Record<string, number>) ?? {}), ...(assessment.controlEffectiveness ?? {}) },
        updatedAt: new Date(),
      },
    });
  } else {
    await prisma.orgMemory.create({
      data: {
        orgId,
        avgActualLoss: assessment.avgActualLoss,
        controlEffectiveness: assessment.controlEffectiveness ?? {},
        priorAssessmentCount: 1,
      },
    });
  }
}

export async function recordPriorAssessment(
  prisma: PrismaClient,
  orgId: string,
  assessmentId: string,
  industry: string,
  scenarioType: string,
  actualLoss?: number,
  simulatedLoss?: number,
  completedAt?: Date
): Promise<void> {
  // Simplified: record assessment outcome for org learning
  await prisma.riskAssessment.update({
    where: { id: assessmentId },
    data: { status: 'COMPLETED' },
  });

  // Update prior assessment count in org memory
  const existing = await prisma.orgMemory.findUnique({ where: { orgId } });
  if (existing) {
    await prisma.orgMemory.update({
      where: { orgId },
      data: { priorAssessmentCount: existing.priorAssessmentCount + 1 },
    });
  }
}
