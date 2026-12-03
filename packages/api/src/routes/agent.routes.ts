import { Router, Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import { ToolOrchestrationService } from '../services/tool-orchestration.service';
import { registerAllTools } from '../services/tool-orchestration.tools';
import { getOrgMemory, updateOrgMemory, recordPriorAssessment } from '../services/agent-memory';
import { AgentOrchestrator } from '../services/agent-orchestrator.service';
import { z } from 'zod';

// Shared dependencies
let prisma: PrismaClient;
let orchestrator: AgentOrchestrator;

// Tool orchestration service
let toolService: ToolOrchestrationService;

// Route schemas (Zod validation)
const startAssessmentSchema = z.object({
  orgId: z.string(),
  name: z.string(),
  industry: z.string(),
  scenarioType: z.enum(['CREDENTIAL_THEFT', 'DATA_BREACH', 'FRAUD', 'DISRUPTION', 'REPUTATIONAL']),
  userId: z.string(),
});

const submitReviewSchema = z.object({
  jobId: z.string(),
  decision: z.enum(['APPROVED', 'MODIFIED', 'REJECTED']),
  value: z.any().optional(),
});

const pollStatusSchema = z.object({
  jobId: z.string(),
});

export function registerAgentRoutes(
  _prisma: PrismaClient,
  _toolService: ToolOrchestrationService,
  _config: {
    azureAD: { clientId: string; clientSecret: string; tenantId: string };
    siem: { apiKey: string; baseUrl: string };
    vapt: { apiKey: string; baseUrl: string };
    benchmarks: {};  // { benchmarksConfig: any };
    historical: {};  // { historicalConfig: any };
  }
) {
  const router = Router();
  prisma = _prisma;
  toolService = _toolService;

  // Initialize orchestrator after tools are registered
  function initOrchestrator() {
    if (!orchestrator) {
      orchestrator = new AgentOrchestrator(prisma, toolService);
    }
  }

  // 1. Start new agent assessment
  router.post('/assessments/start', async (req: Request, res: Response) => {
    try {
      const result = startAssessmentSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: 'Validation failed', issues: result.error.format() });
      }

      const { orgId, name, industry, scenarioType, userId } = result.data;

      // Check if org has OrgMemory; create/update if not
      await getOrgMemory(prisma, orgId);

      // Create risk assessment (wizard scaffold)
      const assessment = await prisma.riskAssessment.create({
        data: {
          orgId,
          name,
          industry,
          scenarioType,
          status: 'DRAFT',
          currentStep: 1,
        },
      });

      // Register all 5 tools for this org
      registerAllTools(toolService, {
        azureAD: { clientId: config.azureAD.clientId, clientSecret: config.azureAD.clientSecret, tenantId: config.azureAD.tenantId },
        siem: { apiKey: config.siem.apiKey, baseUrl: config.siem.baseUrl },
        vapt: { apiKey: config.vapt.apiKey, baseUrl: config.vapt.baseUrl },
        benchmarks: {},
        historical: {},
      });

      // Initialize agent job
      await prisma.agentJob.create({
        data: {
          assessmentId: assessment.id,
          orgId,
          status: 'RUNNING',
          currentStep: 0,
        },
      });

      initOrchestrator();

      res.status(201).json({
        assessmentId: assessment.id,
        orgId,
        currentStep: 1,
        status: 'STARTED',
      });
    } catch (error) {
      console.error('Failed to start assessment:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // 2. Poll job status
  router.post('/assessments/status', async (req: Request, res: Response) => {
    try {
      const result = pollStatusSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: 'Validation failed' });
      }

      const jobId = result.data.jobId;
      const job = await prisma.agentJob.findUnique({ where: { id: jobId } });

      if (!job) {
        return res.status(404).json({ error: 'Job not found' });
      }

      const assessment = await prisma.riskAssessment.findUnique({ where: { id: job.assessmentId } });

      res.json({
        jobId: job.id,
        status: job.status,
        currentStep: job.currentStep,
        assessmentStatus: assessment?.status,
        currentStepData: assessment,
        workingMemory: job.workingMemory,
        orgId: job.orgId,
        approvedSteps: assessment?.userOverrides || {},
      });
    } catch (error) {
      console.error('Failed to poll status:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  // 3. Submit human review for a step
  router.post('/assessments/review', async (req: Request, res: Response) => {
    try {
      const result = submitReviewSchema.safeParse(req.body);
      if (!result.success) {
        return res.status(400).json({ error: 'Validation failed', issues: result.error.format() });
      }

      const { jobId, decision, value } = result.data;
      const job = await prisma.agentJob.findUnique({ where: { id: jobId } });

      if (!job) {
        return res.status(404).json({ error: 'Job not found' });
      }

      const updatedState = await orchestrator.submitReview(jobId, decision, value);

      res.json({
        jobId,
        status: updatedState.status,
        currentStep: updatedState.currentStep,
        contradictions: updatedState.contradictions,
        approvedSteps: updatedState.approvedSteps,
      });
    } catch (error) {
      console.error('Failed to submit review:', error);
      res.status(500).json({ error: 'Internal server error' });
    }
  });

  return router;
}

export const config = {
  azureAD: { clientId: process.env.AZURE_CLIENT_ID || '', clientSecret: process.env.AZURE_CLIENT_SECRET || '', tenantId: process.env.AZURE_TENANT_ID || '' },
  siem: { apiKey: process.env.SIEM_API_KEY || '', baseUrl: process.env.SIEM_BASE_URL || 'http://localhost:3001' },
  vapt: { apiKey: process.env.VAPT_API_KEY || '', baseUrl: process.env.VAPT_BASE_URL || 'http://localhost:3002' },
  benchmarks: {},
  historical: {},
};
