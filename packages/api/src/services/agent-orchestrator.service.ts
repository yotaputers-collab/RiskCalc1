import { PrismaClient, AgentJobStatus } from '@prisma/client';
import { ToolOrchestrationService } from './tool-orchestration.service';
import { AgentJobState } from './agent-orchestrator.types';
import { SYNTHESIS_FNS } from './agent-synthesis';
import { detectContradictions, isMaterial } from './agent-contradiction';
import { getOrgMemory } from './agent-memory';

const NON_TRIVIAL_STEPS = new Set([3, 4, 5, 6]);

export class AgentOrchestrator {
  constructor(
    private prisma: PrismaClient,
    private tools: ToolOrchestrationService
  ) {}

  async runAssessment(
    assessmentId: string,
    orgId: string,
    userId: string
  ): Promise<AgentJobState> {
    const agentJob = await this.prisma.agentJob.create({
      data: { assessmentId, orgId, status: 'RUNNING', currentStep: 0, workingMemory: {} },
    });

    return this.getJobState(agentJob.id);
  }

  async advanceStep(jobId: string): Promise<AgentJobState> {
    const job = await this.prisma.agentJob.findUniqueOrThrow({ where: { id: jobId } });
    const nextStep = job.currentStep + 1;

    if (nextStep > 6) {
      await this.completeJob(jobId);
      return this.getJobState(jobId);
    }

    await this.prisma.agentJob.update({
      where: { id: jobId },
      data: { currentStep: nextStep },
    });

    return this.executeStep(jobId, nextStep);
  }

  async executeStep(jobId: string, step: number): Promise<AgentJobState> {
    const job = await this.prisma.agentJob.findUniqueOrThrow({ where: { id: jobId } });
    const context = await this.buildContext(job);

    // Select tools for this step
    const tools = this.selectTools(step, context);

    // Invoke tools through orchestration service
    const results = await this.tools.invokeAll(tools, {}, context);

    // Synthesize estimate using step-specific function
    const synthesize = SYNTHESIS_FNS[step];
    if (!synthesize) {
      throw new Error(`No synthesis function for step ${step}`);
    }

    const { estimate, confidence, provenance } = synthesize(context, results);

    // Check for contradictions against approved prior steps
    const contradictions = detectContradictions(context.approvedSteps, step, estimate);
    const materialContradictions = contradictions.filter(isMaterial);

    if (materialContradictions.length > 0) {
      // Mark prior steps as stale and re-enter review
      for (const c of materialContradictions) {
        await this.prisma.agentStepReview.updateMany({
          where: { agentJobId: jobId, step: c.step },
          data: { humanDecision: 'REJECTED' },
        });
        await this.prisma.agentStepReview.create({
          data: {
            agentJobId: jobId,
            step: c.step,
            agentEstimate: { estimate: context.approvedSteps[c.step]?.value, confidence: 0, provenance: [] },
            humanDecision: 'REJECTED',
          },
        });
      }

      await this.prisma.agentJob.update({
        where: { id: jobId },
        data: {
          status: 'AWAITING_REVIEW',
          currentStep: materialContradictions[0].step,
          workingMemory: {
            ...(job.workingMemory as Record<string, any>),
            [`step${step}Contradiction`]: materialContradictions,
          },
        },
      });

      return {
        ...this.getJobState(jobId),
        status: 'AWAITING_REVIEW',
        contradictions: materialContradictions,
      };
    }

    // Non-trivial steps: pause for human review
    if (NON_TRIVIAL_STEPS.has(step)) {
      await this.prisma.agentJob.update({
        where: { id: jobId },
        data: {
          status: 'AWAITING_REVIEW',
          workingMemory: {
            ...(job.workingMemory as Record<string, any>),
            [`step${step}Estimate`]: { estimate, confidence, provenance },
          },
        },
      });

      await this.prisma.agentStepReview.create({
        data: { agentJobId: jobId, step, agentEstimate: { estimate, confidence, provenance }, humanDecision: 'APPROVED' },
      });

      return { ...this.getJobState(jobId), status: 'AWAITING_REVIEW' };
    }

    // Trivial steps (1, 2): auto-approve and persist
    await this.persistStep(jobId, step, estimate, provenance);
    return this.advanceStep(jobId);
  }

  async submitReview(
    jobId: string,
    decision: 'APPROVED' | 'MODIFIED' | 'REJECTED',
    value?: any
  ): Promise<AgentJobState> {
    const job = await this.prisma.agentJob.findUniqueOrThrow({ where: { id: jobId } });

    if (job.status !== 'AWAITING_REVIEW') {
      throw new Error(`Job is not awaiting review: ${job.status}`);
    }

    const step = job.currentStep;
    const context = await this.buildContext(job);

    // Store human decision
    await this.prisma.agentStepReview.updateMany({
      where: { agentJobId: jobId, step },
      data: { humanDecision: decision, humanValue: value },
    });

    if (decision === 'APPROVED') {
      // Persist approved estimate
      const workingMem = job.workingMemory as any;
      const stepEstimate = workingMem[`step${step}Estimate`];
      if (stepEstimate) {
        await this.persistStep(jobId, step, stepEstimate.estimate, stepEstimate.provenance);
        const assessment = await this.prisma.riskAssessment.findUnique({ where: { id: job.assessmentId } });
        const approvedSteps = (assessment?.userOverrides || {}) as Record<number, any>;
        approvedSteps[step] = { value: stepEstimate.estimate, provenance: stepEstimate.provenance, timestamp: new Date() };
        await this.prisma.riskAssessment.update({
          where: { id: job.assessmentId },
          data: { userOverrides: approvedSteps },
        });
      }
      return this.advanceStep(jobId);
    }

    if (decision === 'MODIFIED') {
      // Apply user override as constraint for subsequent steps
      const assessment = await this.prisma.riskAssessment.findUnique({ where: { id: job.assessmentId } });
      const overrides = (assessment?.userOverrides as Record<number, any>) || {};
      overrides[step] = value;
      await this.prisma.riskAssessment.update({
        where: { id: job.assessmentId },
        data: { userOverrides: overrides },
      });
      // Re-execute step with override in context
      return this.executeStep(jobId, step);
    }

    // REJECTED: restart from this step
    await this.prisma.agentJob.update({
      where: { id: jobId },
      data: { status: 'AWAITING_REVIEW' },
    });
    return this.getJobState(jobId);
  }

  private async persistStep(jobId: string, step: number, estimate: any, provenance: string[]): Promise<void> {
    const job = await this.prisma.agentJob.findUniqueOrThrow({ where: { id: jobId } });
    const assessment = await this.prisma.riskAssessment.findUnique({ where: { id: job.assessmentId } });
    const currentStep = assessment?.currentStep || step;

    // Update RiskAssessment step-specific fields
    const updateData: any = {};
    if (step === 1) updateData.industry = estimate.industry || assessment?.industry;
    if (step === 1) updateData.assessmentPurpose = estimate.assessmentPurpose || assessment?.assessmentPurpose;
    if (step === 2) updateData.scenarioType = estimate.scenarioType || assessment?.scenarioType;
    if (step === 2) updateData.threatActor = estimate.threatActor || assessment?.threatActor;
    if (step === 3 && estimate.min !== undefined) updateData.tef = { min: estimate.min, likely: estimate.likely, max: estimate.max };
    if (step === 4) updateData.threatCapability = estimate.threatCapability || assessment?.threatCapability;
    if (step === 4 && estimate.likely !== undefined) updateData.vulnerabilityProbability = { min: estimate.min, likely: estimate.likely, max: estimate.max };
    if (step === 5 && estimate.likely !== undefined) updateData.lossMagnitude = { min: estimate.min, likely: estimate.likely, max: estimate.max };
    if (step === 6) updateData.controls = estimate;

    // Provenance chain
    const provenanceChain = (assessment?.provenanceChain as Record<number, any>[]) || [];
    provenanceChain.push({ step, estimate, confidence: 100, provenance, timestamp: new Date() });

    await this.prisma.riskAssessment.update({
      where: { id: job.assessmentId },
      data: {
        ...updateData,
        provenanceChain,
        currentStep,
      },
    });

    await this.prisma.agentStepReview.create({
      data: { agentJobId: jobId, step, agentEstimate: { estimate, confidence: 100, provenance }, humanDecision: 'APPROVED' },
    });
  }

  private async buildContext(job: any): Promise<any> {
    const orgMemory = await getOrgMemory(this.prisma, job.orgId);

    return {
      assessmentId: job.assessmentId,
      orgId: job.orgId,
      userId: '',
      currentStep: job.currentStep,
      approvedSteps: {},
      userOverrides: (job as any).userOverrides || {},
      orgMemory,
    };
  }

  private async getJobState(jobId: string): Promise<AgentJobState> {
    const job = await this.prisma.agentJob.findUniqueOrThrow({ where: { id: jobId } });
    return {
      id: job.id,
      assessmentId: job.assessmentId,
      orgId: job.orgId,
      userId: '',
      status: job.status as any,
      currentStep: job.currentStep,
      workingMemory: job.workingMemory || {},
      approvedSteps: {},
      userOverrides: {},
      orgMemory: { avgActualLoss: 0, controlEffectiveness: {}, priorAssessments: [] },
    };
  }

  private async completeJob(jobId: string): Promise<void> {
    await this.prisma.agentJob.update({ where: { id: jobId }, data: { status: 'COMPLETED' } });
  }

  private selectTools(step: number, context: any): string[] {
    const toolMap: Record<number, string[]> = {
      1: ['azure-ad.org-structure'],
      2: [],
      3: ['siem.threat-frequency', 'benchmarks.fair-u', 'historical.prior-assessments'],
      4: ['vapt.vulnerabilities', 'benchmarks.fair-u'],
      5: ['benchmarks.fair-u', 'historical.prior-assessments'],
      6: ['azure-ad.org-structure', 'historical.prior-assessments'],
    };
    return toolMap[step] || [];
  }
}
