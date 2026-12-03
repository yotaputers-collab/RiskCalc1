import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import {
  Button,
  Input,
  Select,
  Checkbox,
  Typography,
  Form,
  FormItem,
  FormLabel,
  FormDescription,
  FormMessage,
  AISuggestionPanel,
  Progress,
  Skeleton,
  MobileStepIndicator,
  cn
} from '@/components/ui';
import { aiSuggestionService } from '@/services/ai-suggestion.service';
import { AssessmentService, AISuggestion, RiskAssessment, SimulationResult } from '@/services/api';
import { useNavigate } from 'react-router-dom';

// ============================================================================
// Step Schemas using Zod for validation
// ============================================================================

const step1Schema = z.object({
  industry: z.string().min(1, 'Industry sector is required'),
  assessmentPurpose: z.string().min(1, 'Assessment purpose is required'),
  organisationScope: z.enum(['All Branches', 'Single Branch', 'Digital Channels Only', 'Head Office + Selected Branches']),
});

const step2Schema = z.object({
  scenarioType: z.enum(['CREDENTIAL_THEFT', 'DATA_BREACH', 'FRAUD', 'DISRUPTION', 'REPUTATIONAL']),
  threatActor: z.string().optional(),
});

const step3Schema = z.object({
  tefMin: z.number().int().min(0, 'Must be >= 0'),
  tefLikely: z.number().int().min(0, 'Must be >= 0'),
  tefMax: z.number().int().min(0, 'Must be >= 0'),
});

const step4Schema = z.object({
  threatCapability: z.enum(['LOW', 'MEDIUM', 'HIGH', 'APT']),
  vulnerabilityMin: z.number().int().min(0, 'Must be >= 0'),
  vulnerabilityLikely: z.number().int().min(0, 'Must be >= 0'),
  vulnerabilityMax: z.number().int().min(0, 'Must be >= 0'),
});

const step5Schema = z.object({
  lossMagnitudeMin: z.number().int().min(0, 'Must be >= 0'),
  lossMagnitudeLikely: z.number().int().min(0, 'Must be >= 0'),
  lossMagnitudeMax: z.number().int().min(0, 'Must be >= 0'),
  lossEventType: z.enum(['BUSINESS_INTERRUPTION', 'FUNDS_TRANSFER_FRAUD', 'DATA_BREACH', 'REGULATORY_FINE']),
});

const step6Schema = z.object({
  mfaEnabled: z.boolean(),
  emailFiltering: z.boolean(),
  edrEnabled: z.boolean(),
  dlpEnabled: z.boolean(),
  sandboxing: z.boolean(),
  zeroTrust: z.boolean(),
  simulationIterations: z.number().int().min(1).max(10000).default(1000),
});

// ============================================================================
// Wizard Component
// ============================================================================

const STEPS = [
  {
    id: 1,
    title: 'Organisation & Context',
    description: 'Select organisation, define assessment scope and industry sector',
    requiredFields: ['industry', 'assessmentPurpose', 'organisationScope'],
  },
  {
    id: 2,
    title: 'Scenario',
    description: 'Define threat scenario and actor',
    requiredFields: ['scenarioType', 'threatActor'],
  },
  {
    id: 3,
    title: 'TEF (Threat Event Frequency)',
    description: 'Estimate threat event frequency - Min/Likely/Max',
    requiredFields: ['tefMin', 'tefLikely', 'tefMax'],
  },
  {
    id: 4,
    title: 'Vulnerability',
    description: 'Assess vulnerability probability and threat capability',
    requiredFields: ['threatCapability', 'vulnerabilityMin', 'vulnerabilityLikely', 'vulnerabilityMax'],
  },
  {
    id: 5,
    title: 'Loss Magnitude',
    description: 'Estimate loss magnitude distribution',
    requiredFields: ['lossMagnitudeMin', 'lossMagnitudeLikely', 'lossMagnitudeMax', 'lossEventType'],
  },
  {
    id: 6,
    title: 'Controls & Simulation',
    description: 'Configure security controls and run Monte Carlo simulation',
    requiredFields: ['mfaEnabled', 'emailFiltering', 'edrEnabled', 'dlpEnabled', 'sandboxing', 'zeroTrust'],
  },
];

export function AssessmentWizard({
  assessmentId,
  orgId,
  onStepChange,
  onFinish,
}: {
  assessmentId: string;
  orgId: string;
  onStepChange: (step: number) => void;
  onFinish: (assessment: RiskAssessment) => void;
}) {
  const [currentStep, setCurrentStep] = useState(1);
  const [completedSteps, setCompletedSteps] = useState<number[]>([]);
  const [aiSuggestions, setAiSuggestions] = useState<AISuggestion[]>([]);
  const [isLoadingAi, setIsLoadingAi] = useState(false);
  const [showSuggestionPanel, setShowSuggestionPanel] = useState(false);
  const [selectedSuggestion, setSelectedSuggestion] = useState<AISuggestion | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formState, setFormState] = useState<any>({});
  const [simulationResult, setSimulationResult] = useState<SimulationResult | null>(null);
  const [simulationRunning, setSimulationRunning] = useState(false);
  const navigate = useNavigate();

  // Initialize form for current step using react-hook-form
  const {
    register,
    handleSubmit,
    control,
    formState: rfFormState,
    reset,
    setValue,
  } = useForm<any>({
    mode: 'onChange',
    reValidate: false,
    defaultValues: {},
  });

  // Track form validity
  const isFormValid = 
    rfFormState.errors?.fieldErrors ? 
    Object.values(rfFormState.fieldErrors).some(err => err?.length > 0) : false;

  // Effect: fetch AI suggestions when step changes
  useEffect(() => {
    if (currentStep >= 1 && currentStep <= 6) {
      fetchAiSuggestions(currentStep);
    }
  }, [currentStep]);

  // Effect: manage completed steps
  useEffect(() => {
    // Mark step as complete if we've moved past it
    if (currentStep > 1 && completedSteps[currentStep - 2] !== currentStep - 1) {
      const newCompleted = [...completedSteps, currentStep - 1];
      setCompletedSteps(newCompleted);
    }
  }, [currentStep, completedSteps]);

  // Fetch AI suggestions
  const fetchAiSuggestions = async (stepNum: number) => {
    setIsLoadingAi(true);
    try {
      const suggestions = await aiSuggestionService.getSuggestions(
        stepNum,
        assessmentId,
        formState
      );
      setAiSuggestions(suggestions);
      setShowSuggestionPanel(suggestions.length > 0);
    } catch (error) {
      console.error('Failed to fetch AI suggestions:', error);
    } finally {
      setIsLoadingAi(false);
    }
  };

  // Handle suggestion acceptance
  const handleAcceptSuggestion = (suggestion: AISuggestion) => {
    setSelectedSuggestion(suggestion);
    setShowSuggestionPanel(false);
    // Apply suggestion to form state
    applySuggestionToForm(suggestion);
  };

  const handleDismissSuggestion = (suggestion: AISuggestion) => {
    setShowSuggestionPanel(false);
    aiSuggestionService.dismissSuggestion(suggestion);
  };

  const applySuggestionToForm = (suggestion: AISuggestion) => {
    // Map suggestions to form field updates
    const updates: any = {};
    
    switch (suggestion.type) {
      case 'Suggested TEF':
        updates.tefMin = 8;
        updates.tefLikely = 24;
        updates.tefMax = 52;
        setValue('tefMin', 8, { shouldValidate: true });
        setValue('tefLikely', 24, { shouldValidate: true });
        setValue('tefMax', 52, { shouldValidate: true });
        break;
      case 'Suggested Scenario Type':
        updates.scenarioType = 'CREDENTIAL_THEFT';
        setValue('scenarioType', 'CREDENTIAL_THEFT', { shouldValidate: true });
        break;
      case 'TEF Estimate':
        updates.tefMin = 8;
        updates.tefLikely = 24;
        updates.tefMax = 52;
        break;
      case 'Vulnerability Estimate':
        updates.vulnerabilityMin = 5;
        updates.vulnerabilityLikely = 15;
        updates.vulnerabilityMax = 35;
        break;
      case 'Threat Capability':
        updates.threatCapability = 'MEDIUM';
        break;
      case 'Loss Magnitude Estimate':
        updates.lossMagnitudeMin = 5000000;
        updates.lossMagnitudeLikely = 25000000;
        updates.lossMagnitudeMax = 100000000;
        break;
      case 'Control Recommendation':
        updates.mfaEnabled = true;
        updates.emailFiltering = true;
        updates.edrEnabled = true;
        updates.dlpEnabled = true;
        break;
    }
    
    setFormState({ ...formState, ...updates });
  };

  // Handle finish
  const onFinishHandler = async (data: any) => {
    setIsSubmitting(true);
    try {
      // Validate with Zod
      const step = currentStep;
      let validated = { success: true };
      
      switch (step) {
        case 1:
          validated = step1Schema.safeParse(data);
          break;
        case 2:
          validated = step2Schema.safeParse(data);
          break;
        case 3:
          validated = step3Schema.safeParse(data);
          break;
        case 4:
          validated = step4Schema.safeParse(data);
          break;
        case 5:
          validated = step5Schema.safeParse(data);
          break;
        case 6:
          validated = step6Schema.safeParse(data);
          break;
      }
      
      if (!validated.success) {
        // Show errors
        return;
      }
      
      // Update assessment via API
      const response = await AssessmentService.update(orgId, assessmentId, step, {
        step,
        data: validated.data,
      });
      
      if (response.data && step === 6) {
        // Start simulation
        await startSimulation(validated.data);
      }
      
      onFinish(response.data);
    } catch (error) {
      console.error('Failed to finish assessment:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Start simulation
  const startSimulation = async (data: any) => {
    setSimulationRunning(true);
    try {
      const response = await AssessmentService.startSimulation(assessmentId, data.simulationIterations);
      // Poll for results
      let attempts = 0;
      const maxAttempts = 30;
      
      while (attempts < maxAttempts) {
        await new Promise(resolve => setTimeout(resolve, 1000)); // 1s polling
        attempts++;
        
        const statusResponse = await AssessmentService.getSimulationStatus(response.data.jobId || '');
        if (statusResponse.data?.status === 'completed') {
          setSimulationResult(statusResponse.data);
          break;
        }
      }
    } catch (error) {
      console.error('Simulation error:', error);
    } finally {
      setSimulationRunning(false);
    }
  };

  // Render step
  const renderStep = () => {
    switch (currentStep) {
      case 1:
        return renderStep1();
      case 2:
        return renderStep2();
      case 3:
        return renderStep3();
      case 4:
        return renderStep4();
      case 5:
        return renderStep5();
      case 6:
        return renderStep6();
      default:
        return null;
    }
  };

  // Render Step 1
  const renderStep1 = () => {
    const { register, formState: rfState } = useForm<any>({
      mode: 'onChange',
      reValidate: false,
      defaultValues: formState,
    });

    return (
      <div className="p-4">
        <Typography variant="h3" className="mb-4">
          Organisation & Context
        </Typography>
        
        {aiSuggestions.length > 0 && (
          <AISuggestionPanel
            suggestions={aiSuggestions}
            onAccept={handleAcceptSuggestion}
            onDismiss={handleDismissSuggestion}
            isLoading={isLoadingAi}
          />
        )}
        
        <Form onSubmit={handleSubmit(onFinishHandler)} className="max-w-2xl">
          <Typography variant="small" className="text-gray-500 mb-4">
            Provide the basic context for your FAIR risk assessment
          </Typography>
          
          <FormItem>
            <FormLabel>Industry Sector</FormLabel>
            <Select
              {...register({ name: 'industry', value: formState.industry })}
            >
              <Select.Item value="Financial Services">Financial Services</Select.Item>
              <Select.Item value="Insurance">Insurance</Select.Item>
              <Select.Item value="Investment Management">Investment Management</Select.Item>
              <Select.Item value="Fintech">Fintech</Select.Item>
            </Select>
          </FormItem>
          
          <FormItem>
            <FormLabel>Assessment Purpose</FormLabel>
            <Select
              {...register({ name: 'assessmentPurpose', value: formState.assessmentPurpose })}
            >
              <Select.Item value="Regulatory Compliance">Regulatory Compliance (CBN)</Select.Item>
              <Select.Item value="Risk Quantification">Risk Quantification for Board</Select.Item>
              <Select.Item value="Cyber Insurance">Cyber Insurance Underwriting</Select.Item>
              <Select.Item value="Post-Incident Review">Post-Incident Review</Select.Item>
            </Select>
          </FormItem>
          
          <FormItem>
            <FormLabel>Organisation Scope</FormLabel>
            <Select
              {...register({ name: 'organisationScope', value: formState.organisationScope })}
            >
              <Select.Item value="All Branches">All Branches</Select.Item>
              <Select.Item value="Single Branch">Single Branch</Select.Item>
              <Select.Item value="Digital Channels Only">Digital Channels Only</Select.Item>
              <Select.Item value="Head Office + Selected Branches">Head Office + Selected Branches</Select.Item>
            </Select>
          </FormItem>
          
          <div className="flex justify-end gap-3 mt-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStepChange(1)}
              disabled={currentStep === 1}
            >
              Prev
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={currentStep === 6 || isSubmitting}
            >
              {currentStep === 6 ? 'Generate Report' : 'Continue →'}
            </Button>
          </div>
        </Form>
      </div>
    );
  };

  // Render Step 2
  const renderStep2 = () => {
    const { register } = useForm<any>({
      mode: 'onChange',
      reValidate: false,
      defaultValues: formState,
    });

    return (
      <div className="p-4">
        <Typography variant="h3" className="mb-4">
          Scenario Definition
        </Typography>
        
        {aiSuggestions.length > 0 && (
          <AISuggestionPanel
            suggestions={aiSuggestions}
            onAccept={handleAcceptSuggestion}
            onDismiss={handleDismissSuggestion}
            isLoading={isLoadingAi}
          />
        )}
        
        <Form onSubmit={handleSubmit(onFinishHandler)} className="max-w-2xl">
          <Typography variant="small" className="text-gray-500 mb-4">
            Define the threat scenario
          </Typography>
          
          <FormItem>
            <FormLabel>Scenario Type</FormLabel>
            <Select
              {...register({ name: 'scenarioType', value: formState.scenarioType })}
            >
              <Select.Item value="CREDENTIAL_THEFT">Credential Theft</Select.Item>
              <Select.Item value="DATA_BREACH">Data Breach</Select.Item>
              <Select.Item value="FRAUD">Fraud</Select.Item>
              <Select.Item value="DISRUPTION">Disruption</Select.Item>
              <Select.Item value="REPUTATIONAL">Reputational</Select.Item>
            </Select>
          </FormItem>
          
          <FormItem>
            <FormLabel>Threat Actor (optional)</FormLabel>
            <Input
              placeholder="e.g., Organized crime group, insider threat"
              {...register({ name: 'threatActor', value: formState.threatActor })}
            />
          </FormItem>
          
          <div className="flex justify-end gap-3 mt-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStepChange(2)}
              disabled={currentStep === 2}
            >
              Prev
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={isSubmitting}
            >
              {currentStep === 6 ? 'Generate Report' : 'Continue →'}
            </Button>
          </div>
        </Form>
      </div>
    );
  };

  // Render Step 3
  const renderStep3 = () => {
    const { register } = useForm<any>({
      mode: 'onChange',
      reValidate: false,
      defaultValues: formState,
    });

    return (
      <div className="p-4">
        <Typography variant="h3" className="mb-4">
          Threat Event Frequency (TEF)
        </Typography>
        
        {aiSuggestions.length > 0 && (
          <AISuggestionPanel
            suggestions={aiSuggestions}
            onAccept={handleAcceptSuggestion}
            onDismiss={handleDismissSuggestion}
            isLoading={isLoadingAi}
          />
        )}
        
        <Typography variant="small" className="text-gray-500 mb-4">
          Estimate the number of threat events per year (Min/Likely/Max)
        </Typography>
        
        <Form onSubmit={handleSubmit(onFinishHandler)} className="max-w-2xl">
          <FormItem>
            <FormLabel>Min Events/Year</FormLabel>
            <Input
              type="number"
              placeholder="e.g., 8"
              {...register({ name: 'tefMin', value: formState.tefMin })}
            />
          </FormItem>
          
          <FormItem>
            <FormLabel>Likely Events/Year</FormLabel>
            <Input
              type="number"
              placeholder="e.g., 24"
              {...register({ name: 'tefLikely', value: formState.tefLikely })}
            />
          </FormItem>
          
          <FormItem>
            <FormLabel>Max Events/Year</FormLabel>
            <Input
              type="number"
              placeholder="e.g., 52"
              {...register({ name: 'tefMax', value: formState.tefMax })}
            />
          </FormItem>
          
          <div className="flex justify-end gap-3 mt-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStepChange(3)}
              disabled={currentStep === 3}
            >
              Prev
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={isSubmitting}
            >
              {currentStep === 6 ? 'Generate Report' : 'Continue →'}
            </Button>
          </div>
        </Form>
      </div>
    );
  };

  // Render Step 4
  const renderStep4 = () => {
    const { register } = useForm<any>({
      mode: 'onChange',
      reValidate: false,
      defaultValues: formState,
    });

    return (
      <div className="p-4">
        <Typography variant="h3" className="mb-4">
          Vulnerability Assessment
        </Typography>
        
        {aiSuggestions.length > 0 && (
          <AISuggestionPanel
            suggestions={aiSuggestions}
            onAccept={handleAcceptSuggestion}
            onDismiss={handleDismissSuggestion}
            isLoading={isLoadingAi}
          />
        )}
        
        <Typography variant="small" className="text-gray-500 mb-4">
          Assess the probability that existing vulnerabilities will be exploited
        </Typography>
        
        <Form onSubmit={handleSubmit(onFinishHandler)} className="max-w-2xl">
          <FormItem>
            <FormLabel>Threat Capability</FormLabel>
            <Select
              {...register({ name: 'threatCapability', value: formState.threatCapability })}
            >
              <Select.Item value="LOW">Low (Opportunistic)</Select.Item>
              <Select.Item value="MEDIUM">Medium</Select.Item>
              <Select.Item value="HIGH">High (Targeted)</Select.Item>
              <Select.Item value="APT">APT (Advanced Persistent Threat)</Select.Item>
            </Select>
          </FormItem>
          
          <FormItem>
            <FormLabel>Vulnerability Probability</FormLabel>
            <div className="grid grid-cols-3 gap-3">
              <Input
                type="number"
                placeholder="Min %"
                {...register({ name: 'vulnerabilityMin', value: formState.vulnerabilityMin })}
              />
              <Input
                type="number"
                placeholder="Likely %"
                {...register({ name: 'vulnerabilityLikely', value: formState.vulnerabilityLikely })}
              />
              <Input
                type="number"
                placeholder="Max %"
                {...register({ name: 'vulnerabilityMax', value: formState.vulnerabilityMax })}
              />
            </div>
          </FormItem>
          
          <div className="flex justify-end gap-3 mt-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStepChange(4)}
              disabled={currentStep === 4}
            >
              Prev
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={isSubmitting}
            >
              {currentStep === 6 ? 'Generate Report' : 'Continue →'}
            </Button>
          </div>
        </Form>
      </div>
    );
  };

  // Render Step 5
  const renderStep5 = () => {
    const { register } = useForm<any>({
      mode: 'onChange',
      reValidate: false,
      defaultValues: formState,
    });

    return (
      <div className="p-4">
        <Typography variant="h3" className="mb-4">
          Loss Magnitude
        </Typography>
        
        {aiSuggestions.length > 0 && (
          <AISuggestionPanel
            suggestions={aiSuggestions}
            onAccept={handleAcceptSuggestion}
            onDismiss={handleDismissSuggestion}
            isLoading={isLoadingAi}
          />
        )}
        
        <Typography variant="small" className="text-gray-500 mb-4">
          Estimate the potential financial impact (Min/Likely/Max) in NGN
        </Typography>
        
        <Form onSubmit={handleSubmit(onFinishHandler)} className="max-w-2xl">
          <FormItem>
            <FormLabel>Min Loss (NGN)</FormLabel>
            <Input
              type="number"
              placeholder="e.g., 5000000"
              {...register({ name: 'lossMagnitudeMin', value: formState.lossMagnitudeMin })}
            />
          </FormItem>
          
          <FormItem>
            <FormLabel>Likely Loss (NGN)</FormLabel>
            <Input
              type="number"
              placeholder="e.g., 25000000"
              {...register({ name: 'lossMagnitudeLikely', value: formState.lossMagnitudeLikely })}
            />
          </FormItem>
          
          <FormItem>
            <FormLabel>Max Loss (NGN)</FormLabel>
            <Input
              type="number"
              placeholder="e.g., 100000000"
              {...register({ name: 'lossMagnitudeMax', value: formState.lossMagnitudeMax })}
            />
          </FormItem>
          
          <FormItem>
            <FormLabel>Loss Event Type</FormLabel>
            <Select
              {...register({ name: 'lossEventType', value: formState.lossEventType })}
            >
              <Select.Item value="BUSINESS_INTERRUPTION">Business Interruption</Select.Item>
              <Select.Item value="FUNDS_TRANSFER_FRAUD">Funds Transfer Fraud</Select.Item>
              <Select.Item value="DATA_BREACH">Data Breach</Select.Item>
              <Select.Item value="REGULATORY_FINE">Regulatory Fine</Select.Item>
            </Select>
          </FormItem>
          
          <div className="flex justify-end gap-3 mt-6">
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStepChange(5)}
              disabled={currentStep === 5}
            >
              Prev
            </Button>
            <Button
              variant="primary"
              size="sm"
              type="submit"
              disabled={isSubmitting}
            >
              {currentStep === 6 ? 'Generate Report' : 'Continue →'}
            </Button>
          </div>
        </Form>
      </div>
    );
  };

  // Render Step 6
  const renderStep6 = () => {
    const { register } = useForm<any>({
      mode: 'onChange',
      reValidate: false,
      defaultValues: formState,
    });

    return (
      <div className="p-4">
        <Typography variant="h3" className="mb-4">
          Controls & Simulation
        </Typography>
        
        {aiSuggestions.length > 0 && (
          <AISuggestionPanel
            suggestions={aiSuggestions}
            onAccept={handleAcceptSuggestion}
            onDismiss={handleDismissSuggestion}
            isLoading={isLoadingAi}
          />
        )}
        
        <Typography variant="small" className="text-gray-500 mb-4">
          Configure security controls and run Monte Carlo simulation (default: 1,000 iterations, <3s for 10,000)
        </Typography>
        
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div>
            <FormItem>
              <FormLabel>MFA Enabled</FormLabel>
              <Checkbox
                {...register({ name: 'mfaEnabled', value: formState.mfaEnabled })}
              />
            </FormItem>
          </div>
          
          <div>
            <FormItem>
              <FormLabel>Email Filtering</FormLabel>
              <Checkbox
                {...register({ name: 'emailFiltering', value: formState.emailFiltering })}
              />
            </FormItem>
          </div>
          
          <div>
            <FormItem>
              <FormLabel>EDR Enabled</FormLabel>
              <Checkbox
                {...register({ name: 'edrEnabled', value: formState.edrEnabled })}
              />
            </FormItem>
          </div>
          
          <div>
            <FormItem>
              <FormLabel>DLP Enabled</FormLabel>
              <Checkbox
                {...register({ name: 'dlpEnabled', value: formState.dlpEnabled })}
              />
            </FormItem>
          </div>
        </div>
        
        <div className="grid grid-cols-2 gap-4 mb-6">
          <div>
            <FormItem>
              <FormLabel>Zero Trust Architecture</FormLabel>
              <Checkbox
                {...register({ name: 'zeroTrust', value: formState.zeroTrust })}
              />
            </FormItem>
          </div>
          
          <div>
            <FormItem>
              <FormLabel>Simulation Iterations</FormLabel>
              <Input
                type="number"
                placeholder="1000 (default) / max 10000"
                {...register({ name: 'simulationIterations', value: formState.simulationIterations })}
              />
              <p className="text-xs text-gray-500 mt-1">
                Higher iterations = more accurate but slower
              </p>
            </FormItem>
          </div>
        </div>
        
        {simulationResult && (
          <div className="mt-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
            <Typography variant="h4" className="mb-3">
              Simulation Results
            </Typography>
            <div className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <Typography variant="small" className="text-gray-500">ALE (Annualized Loss Expectancy)</Typography>
                <Typography variant="h3" className="text-blue-600">{simulationResult.ale}₦</Typography>
              </div>
              <div>
                <Typography variant="small" className="text-gray-500">Min / Max</Typography>
                <Typography variant="small">
                  {simulationResult.aleMin}₦ / {simulationResult.aleMax}₦
                </Typography>
              </div>
            </div>
            
            <Progress value={simulationResult.projection.roi} max={100} />
            <Typography variant="small" className="text-gray-500 mt-2">
              ROI: {simulationResult.projection.roi}%
            </Typography>
          </div>
        )}
        
        <div className="flex justify-end gap-3 mt-6">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onStepChange(5)}
            disabled={currentStep === 5}
          >
            Prev
          </Button>
          <Button
            variant="primary"
            size="sm"
            type="submit"
            disabled={isSubmitting || simulationRunning}
            className="w-full"
          >
            {simulationRunning ? 'Running Simulation...' : 'Generate Risk Report'}
          </Button>
        </div>
      </div>
    );
  };

  // Render main component
  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header with progress */}
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 py-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-gray-900">
              FAIR Risk Assessment Wizard
            </h2>
            <p className="text-sm text-gray-500">
              Step {currentStep} of {STEPS.length}
            </p>
          </div>
        </div>
      </header>

      {/* Progress indicator */}
      <div className="bg-gray-50 py-3">
        <div className="max-w-7xl mx-auto">
          {STEPS.map((step, idx) => (
            <div
              key={step.id}
              className={`flex items-center gap-2 ${
                idx < currentStep - 1
                  ? 'text-green-600 font-medium transition-colors'
                  : idx === currentStep - 1
                    ? 'text-blue-600 font-medium'
                    : 'text-gray-400'
              }`}
            >
              <span className="w-3 h-3 rounded-full bg-${
                idx < currentStep - 1 ? 'green-600' : idx === currentStep - 1 ? 'blue-600' : 'gray-300'
              } transition-colors"></span>
              {step.title}
              {idx < currentStep - 1 ? ' ✓' : ''}
            </div>
          ))}
        </div>
      </div>

      {/* Main content area */}
      <main className="p-4">
        {renderStep()}
      </main>

      {/* Mobile step indicator */}
      <MobileStepIndicator
        currentStep={currentStep}
        completedSteps={completedSteps}
      />

      {/* Navigation footer */}
      <footer className="border-t border-gray-200 p-4 bg-white">
        <div className="flex justify-between items-center">
          {currentStep > 1 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStepChange(currentStep - 1)}
            >
              Prev
            </Button>
          )}
          
          {currentStep < STEPS.length && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => onStepChange(currentStep + 1)}
            >
              Next →
            </Button>
          )}
          
          {currentStep === STEPS.length && !isSubmitting && !simulationRunning && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => onFinishHandler(formState)}
              disabled={isSubmitting || simulationRunning}
            >
              Generate Report
            </Button>
          )}
          
          {isSubmitting && (
            <span className="text-sm text-gray-500">Generating...</span>
          )}
          
          {simulationRunning && (
            <span className="text-sm text-gray-500">Running simulation...</span>
          )}
        </div>
      </footer>
    </div>
  );
}

// ============================================================================
// Export types for use in other components
// ============================================================================

export type { 
  RiskAssessment,
  AISuggestion,
  SimulationResult,
  STEPS
};