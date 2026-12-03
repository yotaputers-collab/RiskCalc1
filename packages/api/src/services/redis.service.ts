import Redis from 'ioredis';

// Create Redis client
export const redisClient = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
});

// Export helper functions
export const delay = (ms: number): Promise<void> => {
  return new Promise(resolve => setTimeout(resolve, ms));
};

// Export queue wrapper
export const Simulation_Queue = {
  name: 'simulation',
  
  async addJob(data: any): Promise<string> {
    const jobId = await redisClient.add(Simulation_Queue.name, data);
    return jobId;
  },
  
  async getJobStatus(jobId: string): Promise<any> {
    const job = await redisClient.getJob(jobId);
    if (!job) return null;
    
    const state = await job.state();
    const returnvalue = await job.returnvalue();
    
    return {
      jobId,
      state,
      returnvalue,
    };
  },
  
  async getJobLogs(jobId: string): Promise<string[]> {
    const job = await redisClient.getJob(jobId);
    if (!job) return [];
    
    const logs = await job.logs();
    return logs;
  },
};