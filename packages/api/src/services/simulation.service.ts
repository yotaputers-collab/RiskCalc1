import { redisClient } from '@/services/redis.service';
import { prisma } from '@/services/prisma.service';
import { v4 as uuidv4 } from 'uuid';

// Type definitions
interface SimulationJob {
  assessmentId: string;
  iterations: number;
  status: 'pending' | 'running' | 'completed' | 'failed';
  result?: any;
  error?: string;
}

class SimulationService {
  async startSimulation(assessmentId: string, iterations: number): Promise<string> {
    // Validate assessment exists
    const assessment = await prisma.riskAssessment.findFirst({
      where: { id: assessmentId },
    });
    
    if (!assessment) {
      throw new Error('Assessment not found');
    }
    
    // Validate controls are configured
    const controls = await prisma.controls.findFirst({
      where: { assessmentId },
    });
    
    if (!controls) {
      throw new Error('Controls not configured. Please complete step 6 first.');
    }
    
    // Create simulation record
    const simulationId = uuidv4();
    
    await prisma.simulation.create({
      data: {
        assessmentId,
        iterations,
        status: 'pending',
        simulationId,
      },
    });
    
    // Add to BullMQ queue
    const job = await redisClient.add('simulation', {
      assessmentId,
      iterations,
      simulationId,
    });
    
    return simulationId;
  }
  
  async getSimulationStatus(simulationId: string): Promise<SimulationJob | null> {
    const job = await redisClient.getJob(simulationId);
    if (!job) {
      // Check database for simulation record
      const simulation = await prisma.simulation.findFirst({
        where: { simulationId },
      });
      
      if (simulation) {
        return {
          assessmentId: simulation.assessmentId,
          iterations: simulation.iterations,
          status: simulation.status,
          result: simulation.result,
          error: simulation.error,
        };
      }
      
      return null;
    }
    
    return job.getReturnValue() as SimulationJob | null;
  }
  
  async getSimulationByAssessment(assessmentId: string): Promise<SimulationJob | null> {
    const simulations = await prisma.simulation.findMany({
      where: { assessmentId },
    });
    
    if (simulations.length === 0) {
      return null;
    }
    
    // Return the most recent simulation
    return simulations[0];
  }
}

// Export default SimulationService
export default SimulationService;