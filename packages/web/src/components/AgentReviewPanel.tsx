import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { AgentService } from '@/services/api';
import { Card, CardHeader, CardTitle, CardDescription, Button } from '@/components/ui';

interface StepReviewData {
  step: number;
  estimate: any;
  humanValue?: any;
}

export function AgentReviewPanel({
  jobId,
  stepData,
  onApproved,
}: {
  jobId: string;
  stepData: StepReviewData;
  onApproved: (step: number) => void;
}) {
  const [modifiedValue, setModifiedValue] = useState<any>(null);

  const submitReview = useMutation({
    mutationFn: ({ decision, value }: { decision: 'APPROVED' | 'MODIFIED' | 'REJECTED'; value?: any }) =>
      AgentService.review(jobId, decision, value),
    onSuccess: (res) => {
      onApproved(res.jobId ? stepData.step : stepData.step);
    },
    onError: (err) => {
      console.error('Review submission failed:', err);
    },
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle>Step {stepData.step} Review</CardTitle>
        <CardDescription>Agent estimate: {JSON.stringify(stepData.estimate)}</CardDescription>
      </CardHeader>

      {stepData.humanValue !== undefined && (
        <div className="mt-4 p-4 bg-gray-50 rounded border">
          <h4 className="font-medium">Your Modification:</h4>
          <pre className="text-sm">{JSON.stringify(stepData.humanValue, null, 2)}</pre>
        </div>
      )}

      <div className="mt-4 space-y-2">
        <Button
          onClick={() => submitReview.mutate({ decision: 'APPROVED' })}
          className="bg-green-500 hover:bg-green-600 text-white"
        >
          ✅ Approve
        </Button>
        <Button
          onClick={() => submitReview.mutate({ decision: 'MODIFIED' })}
          className="bg-yellow-500 hover:bg-yellow-600 text-black"
        >
          🔄 Modify
        </Button>
        <Button
          onClick={() => submitReview.mutate({ decision: 'REJECTED' })}
          className="bg-red-500 hover:bg-red-600 text-white"
        >
          ❌ Reject
        </Button>
      </div>
    </Card>
  );
}