import React from 'react';
import { Badge, Alert } from '@/components/ui';
import type { AISuggestion } from '@/services/api';

interface AISuggestionPanelProps {
  suggestions: AISuggestion[];
  onAccept: (suggestion: AISuggestion) => void;
  onDismiss: (suggestion: AISuggestion) => void;
  isLoading?: boolean;
}

export function AISuggestionPanel({
  suggestions,
  onAccept,
  onDismiss,
  isLoading = false,
}: AISuggestionPanelProps) {
  if (isLoading) {
    return (
      <Alert variant="info" className="mb-4">
        <div className="flex items-center gap-2">
          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600" />
          <span>Fetching AI recommendations...</span>
        </div>
      </Alert>
    );
  }

  if (!suggestions || suggestions.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3 mb-6">
      {suggestions.map((suggestion, index) => (
        <Alert key={index} variant="info" className="border-blue-200 bg-blue-50">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-medium text-blue-900">{suggestion.type}</span>
                <Badge variant="info">{suggestion.confidence} Confidence</Badge>
              </div>
              <p className="text-blue-800 text-sm mb-2">{suggestion.value}</p>
              <p className="text-blue-700 text-xs mb-2">{suggestion.basis}</p>
              {suggestion.provenance && suggestion.provenance.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {suggestion.provenance.map((source, i) => (
                    <Badge key={i} variant="default" className="text-xs">
                      {source}
                    </Badge>
                  ))}
                </div>
              )}
            </div>
            <div className="flex gap-2 shrink-0">
              <Button
                variant="primary"
                size="sm"
                onClick={() => onAccept(suggestion)}
                className="whitespace-nowrap"
              >
                Accept
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onDismiss(suggestion)}
                className="whitespace-nowrap"
              >
                Dismiss
              </Button>
            </div>
          </div>
        </Alert>
      ))}
    </div>
  );
}

// ============================================================================
// Step Navigation Component
// ============================================================================

const STEPS = [
  { id: 1, title: 'Org & Context', short: 'Context' },
  { id: 2, title: 'Scenario', short: 'Scenario' },
  { id: 3, title: 'TEF', short: 'TEF' },
  { id: 4, title: 'Vulnerability', short: 'Vuln' },
  { id: 5, title: 'Loss Magnitude', short: 'Loss' },
  { id: 6, title: 'Controls & Sim', short: 'Sim' },
];

interface StepNavigationProps {
  currentStep: number;
  completedSteps: number[];
  onStepClick?: (step: number) => void;
  disabled?: boolean;
}

export function StepNavigation({
  currentStep,
  completedSteps,
  onStepClick,
  disabled = false,
}: StepNavigationProps) {
  return (
    <div className="hidden md:flex items-center justify-between mb-6">
      {STEPS.map((step, index) => {
        const isCompleted = completedSteps.includes(step.id);
        const isCurrent = step.id === currentStep;
        const isFuture = step.id > currentStep && !completedSteps.includes(step.id);
        const isPast = step.id < currentStep && !isCompleted;
        
        return (
          <React.Fragment key={step.id}>
            <div
              className={`flex items-center gap-2 ${
                isCurrent ? 'text-blue-600 font-medium' : 
                isCompleted ? 'text-green-600' :
                isFuture ? 'text-gray-400' : 'text-gray-500'
              }`}
            >
              <div className="flex items-center justify-center w-8 h-8 rounded-full border-2 text-sm font-medium transition-all"
                style={{
                  borderColor: isCurrent ? '#2563eb' : isCompleted ? '#16a34a' : '#d1d5db',
                  backgroundColor: isCurrent ? '#dbeafe' : isCompleted ? '#dcfce7' : 'white',
                  color: isCurrent ? '#2563eb' : isCompleted ? '#16a34a' : '#9ca3af',
                }}
              >
                {isCompleted ? '✓' : step.id}
              </div>
              <span className="hidden sm:block">{step.short}</span>
            </div>
            {index < STEPS.length - 1 && (
              <div
                className="flex-1 h-1 mx-2 transition-all"
                style={{
                  backgroundColor: completedSteps.includes(step.id + 1) || (index < currentStep - 1 && completedSteps.includes(step.id)) ? '#16a34a' : '#d1d5db',
                }}
              />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

// ============================================================================
// Mobile Step Indicator
// ============================================================================

export function MobileStepIndicator({
  currentStep,
  completedSteps,
}: StepNavigationProps) {
  return (
    <div className="md:hidden mb-4 flex items-center gap-2 overflow-x-auto pb-2">
      {STEPS.map((step) => {
        const isCompleted = completedSteps.includes(step.id);
        const isCurrent = step.id === currentStep;
        
        return (
          <div
            key={step.id}
            className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 ${
              isCurrent ? 'bg-blue-100 text-blue-700' :
              isCompleted ? 'bg-green-100 text-green-700' :
              'bg-gray-100 text-gray-500'
            }`}
          >
            {isCompleted ? (
              <span className="flex items-center justify-center w-4 h-4 rounded-full bg-green-500 text-white text-xs">✓</span>
            ) : (
              <span className="flex items-center justify-center w-5 h-5 rounded-full border border-current">{step.id}</span>
            )}
            {step.short}
          </div>
        );
      })}
    </div>
  );
}