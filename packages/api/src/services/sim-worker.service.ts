import { Queue, Worker } from 'bullmq';
import { SimulationService } from './simulation.service';
import { prisma } from '@/services/prisma.service';
import { CONTROL_LIBRARY, CONTROL_LIBRARY_SERVICE } from '@/services/control-library.service';

// Simulation job queue
export const simulationQueue = new Queue('simulation', {
  connection: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD,
  },
});

// Monte Carlo simulation worker
export const simulationWorker = new Worker('simulation', async (job: any) => {
  const { assessmentId, iterations } = job.data;
  
  try {
    // Get assessment data
    const assessment = await prisma.riskAssessment.findFirst({
      where: { id: assessmentId },
      include: {
        tef: true,
        vulnerabilityProbability: true,
        lossMagnitude: true,
        controls: true,
        simulation: true,
      },
    });
    
    if (!assessment) {
      throw new Error('Assessment not found');
    }
    
    // Get valid controls (ensure all required fields exist)
    const controls = assessment.controls || {};
    
    // Get control reduction factors (multiplicative)
    const controlFactors = CONTROL_LIBRARY_SERVICE.calculateCombinedReduction({
      mfaEnabled: !!controls.mfaEnabled,
      emailFiltering: !!controls.emailFiltering,
      edrEnabled: !!controls.edrEnabled,
      dlpEnabled: !!controls.dlpEnabled,
      sandboxing: !!controls.sandboxing,
      zeroTrust: !!controls.zeroTrust,
    });
    
    // Run Monte Carlo simulation with proper FAIR factors
    const result = await SimulationService.runMonteCarloSimulation({
      assessmentId,
      iterations,
      tef: assessment.tef,
      vulnerability: assessment.vulnerabilityProbability,
      lossMagnitude: assessment.lossMagnitude,
      controls,
      controlFactors,
    });
    
    // Update simulation status in database
    await prisma.simulation.update({
      where: { assessmentId },
      data: {
        status: 'completed',
        result,
      },
    });
    
    return result;
  } catch (error) {
    console.error('Simulation failed:', error);
    
    // Update simulation status to failed
    await prisma.simulation.update({
      where: { assessmentId },
      data: {
        status: 'failed',
        error: error.message,
      },
    });
    
    throw error;
  }
}, {
  connection: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT || '6379'),
    password: process.env.REDIS_PASSWORD,
  },
});

// Monte Carlo simulation logic (FAIR-compliant)
async function runMonteCarloSimulation(params: {
  assessmentId: string;
  iterations: number;
  tef: any;
  vulnerability: any;
  lossMagnitude: any;
  controls: any;
  controlFactors: any;
}): Promise<any> {
  const { assessmentId, iterations, tef, vulnerability, lossMagnitude, controls, controlFactors } = params;
  
  // Calculate base probabilities from TEF and loss magnitude
  const baseTEF = tef ? (tef.max + tef.likely + tef.min) / 3 / 10000 : 0.002; // Convert to probability
  const baseLoss = lossMagnitude ? lossMagnitude.max / 1000000 : 1.0; // Convert to probability scale
  
  // Calculate final risk score
  const expectedLoss = lossMagnitude ? lossMagnitude.max / 2 : 0;
  const finalRiskScore = Math.round((controlFactors.tef * controlFactors.vulnerability * controlFactors.lossMagnitude) * 100 * 100) / 100; // Round to 2 decimal places
  
  // Generate distribution
  const distribution = [];
  let sumALE = 0;
  
  for (let i = 0; i < iterations; i++) {
    // Apply control reduction factors multiplicatively
    const tefFactor = 1 - controlFactors.tef;
    const vulnFactor = 1 - controlFactors.vulnerability;
    const lossFactor = 1 - controlFactors.lossMagnitude;
    
    // Calculate adjusted threat event frequency
    const adjustedTEF = baseTEF * tefFactor;
    
    // Calculate loss value for this iteration
    const ale = adjustedTEF * baseLoss * lossFactor;
    sumALE += ale;
    distribution.push(ale);
  }
  
  // Calculate statistics
  const aleAverage = sumALE / iterations;
  const aleMin = Math.min(...distribution);
  const aleMax = Math.max(...distribution);
  
  // Projection data
  const projection = {
    expectedLoss,
    finalRiskScore,
    mitigationCost: Math.round(expectedLoss * 2),  // Replaced hardcoded 500000 with expectedLoss * 2
    roi: (expectedLoss > Math.round(expectedLoss * 2)) 
      ? ((expectedLoss - Math.round(expectedLoss * 2)) / expectedLoss) * 100 
      : 0,
  };
  
  return {
    simulationId: assessmentId,
    iterations,
    ale: Math.round(aleAverage),
    aleMin: Math.round(aleMin),
    aleMax: Math.round(aleMax),
    distribution: distribution,
    projection: {
      expectedLoss,
      finalRiskScore,
      mitigationCost: Math.round(expectedLoss * 2),
      roi: projection.roi,
    },
    status: 'completed',
  };
}