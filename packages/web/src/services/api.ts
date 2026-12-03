import { apiClient } from './api';
import { z } from 'zod';

// API Service Methods (Agent-related)
export const AgentService = {
  // Start new agent assessment
  start: (orgId: string, assessmentData: any) =>
    apiClient.post(`/api/agent/assessments/start`, assessmentData),
  
  // Poll agent status
  status: (jobId: string) =>
    apiClient.get(`/api/agent/assessments/status/${jobId}`),
  
  // Submit human review for step
  review: (jobId: string, decision: 'APPROVED' | 'MODIFIED' | 'REJECTED', value?: any) =>
    apiClient.patch(`/api/agent/assessments/${jobId}/review`, {
      decision,
      value,
    }),
  
  // Get agent job details
  job: (jobId: string) =>
    apiClient.get(`/api/agent/assessments/${jobId}`),
};