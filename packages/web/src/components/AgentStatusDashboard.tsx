import { useState, useEffect } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { AgentService } from '@/services/api';
import { Card, CardHeader, CardTitle, CardDescription, Button, Progress, Badge, useToast } from '@/components/ui';
import { cn } from '@/lib/utils';

export function AgentStatusDashboard({ assessmentId }: { assessmentId: string }) {
  const [jobId, setJobId] = useState<string | null>(null);
  const { data: status, isLoading, refetch } = useQuery({
    queryKey: ['agent-status', assessmentId],
    queryFn: async () => {
      const res = await AgentService.status(assessmentId);
      setJobId(res.jobId);
      return res;
    },
    enabled: !!assessmentId,
  });

  const { toast } = useToast();

  const startAssessment = useMutation({
    mutationFn: (data: any) => AgentService.start(assessmentId || '', data),
    onSuccess: (res) => {
      setJobId(res.assessmentId);
      toast({
        title: 'Assessment Started',
        description: 'Agent assessment wizard is running. Monitor status below.',
      });
    },
    onError: (err) => {
      toast({
        title: 'Error',
        description: err.response?.data?.error || 'Failed to start assessment',
        variant: 'destructive',
      });
    },
  });

  const submitReview = useMutation({
    mutationFn: ({
      jobId,
      decision,
      value,
    }: {
      jobId: string;
      decision: 'APPROVED' | 'MODIFIED' | 'REJECTED';
      value?: any;
    }) => AgentService.review(jobId, decision, value),
    onSuccess: () => {
      toast({
        title: 'Review Submitted',
        description: 'Human review submitted. Agent will resume.',
      });
      refetch();
    },
    onError: (err) => {
      toast({
        title: 'Error',
        description: err.response?.data?.error || 'Failed to submit review',
        variant: 'destructive',
      });
    },
  });

  if (!status) {
    return null;
  }

  const contradictions = status.contradictions || [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Agent Assessment Status</CardTitle>
        <CardDescription>
          Job {status.jobId || 'pending'} — Step {status.currentStep}
        </CardDescription>
      </CardHeader>

      <CardDescription>
        <Badge variant={status.status === 'COMPLETED' ? 'default' : 'secondary'}>
          {status.status}
        </Badge>
      </CardDescription>

      {status.status === 'AWAITING_REVIEW' && contradictions.length > 0 && (
        <div className="space-y-2 p-4 bg-red-50 rounded border border-red-200">
          <h4 className="font-medium text-red-800">⚠️ Contradictions Detected</h4>
          <ul className="list-disc pl-5">
            {contradictions.map((c, i) => (
              <li key={i} className="text-sm text-red-700">
                Step {c.step}: {c.reason}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4">
        <Button
          onClick={() => setJobId(null)}
          variant="outline"
          size="sm"
        >
          Refresh
        </Button>
        {status.currentStep > 0 && (
          <div className="mt-2">
            <Progress className="w-32" value={status.currentStep * 100 / 6} />
            <span className="text-xs text-muted-foreground ms-2">
              {status.currentStep}/6
            </span>
          </div>
        )}
      </div>

      {status.status === 'AWAITING_REVIEW' && (
        <div className="mt-4 p-4 bg-blue-50 rounded border border-blue-200">
          <h4 className="font-medium text-blue-800">Awaiting Human Review</h4>
          <p className="text-sm text-blue-600 mt-1">
            Step {status.currentStep} requires your approval/modification/rejection.
          </p>
          <div className="mt-3 space-y-2">
            <Button
              onClick={() => submitReview.mutate({ jobId: status.jobId || '', decision: 'APPROVED' })}
              className="bg-green-500 hover:bg-green-600 text-white"
            >
              ✅ Approve
            </Button>
            <Button
              onClick={() => submitReview.mutate({ jobId: status.jobId || '', decision: 'MODIFIED' })}
              className="bg-yellow-500 hover:bg-yellow-600 text-black"
            >
              🔄 Modify
            </Button>
            <Button
              onClick={() => submitReview.mutate({ jobId: status.jobId || '', decision: 'REJECTED' })}
              className="bg-red-500 hover:bg-red-600 text-white"
            >
              ❌ Reject
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}