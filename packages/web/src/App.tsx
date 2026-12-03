import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PublicClientApplication, InteractionType, BrowserCacheLocation } from '@azure/msal-browser';
import { MsalProvider, MsalAuthenticationTemplate, AuthenticatedTemplate, UnauthenticatedTemplate, useMsal } from '@azure/msal-react';
import { AssessmentWizard } from '@/components/AssessmentWizard';
import { AssessmentResults } from '@/components/AssessmentResults';
import { AgentStatusDashboard } from '@/components/AgentStatusDashboard';
import { AgentReviewPanel } from '@/components/AgentReviewPanel';
import { apiClient } from '@/services/api';
import { AssessmentService } from '@/services/api';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Typography, Badge, Progress } from '@/components/ui';
import { cn } from '@/lib/utils';
import { RiskAssessment } from '@/services/api';

// ... (same msalConfig and msalInstance as before)

const msalConfig = {
  auth: {
    clientId: import.meta.env.VITE_AZURE_AD_CLIENT_ID || 'your-client-id',
    authority: `https://login.microsoftonline.com/${import.meta.env.VITE_AZURE_AD_TENANT_ID || 'common'}`,
    redirectUri: import.meta.env.VITE_AZURE_AD_REDIRECT_URI || window.location.origin + '/auth/callback',
    postLogoutRedirectUri: import.meta.env.VITE_AZURE_AD_REDIRECT_URI || window.location.origin,
  },
  cache: {
    cacheLocation: BrowserCacheLocation.LocalStorage,
    storeAuthStateInCookie: false,
  },
  system: {
    loggerOptions: {
      loggerCallback: (level: any, message: string, containsPii: boolean) => {
        if (containsPii) return;
        switch (level) {
          case 0: // Error
            console.error(message);
            return;
          case 1: // Warning
            console.warn(message);
            return;
          case 2: // Info
            console.info(message);
            return;
          case 3: // Verbose
            console.debug(message);
            return;
        }
      },
    },
  },
};

const msalInstance = new PublicClientApplication(msalConfig);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 1000 * 60 * 5, // 5 minutes
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// ... (same AuthenticatedLayout as before, but with agent components integrated)

// ============================================================================
// Authenticated Layout with Agent Components
// ============================================================================
function AuthenticatedLayout() {
  const { instance, accounts } = useMsal();
  const [assessments, setAssessments] = useState<RiskAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeAssessment, setActiveAssessment] = useState<RiskAssessment | null>(null);
  const [currentView, setCurrentView] = useState<'list' | 'wizard' | 'results'>('list');
  const [orgId, setOrgId] = useState<string>('');
  const [user, setUser] = useState<any>(null);

  // Get orgId from URL or user
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const urlOrgId = params.get('orgId');
    if (urlOrgId) {
      setOrgId(urlOrgId);
    } else if (accounts.length > 0) {
      const claims = accounts[0].idTokenClaims as any;
      setOrgId(claims?.orgId || 'default-org');
      setUser(accounts[0]);
    }
  }, [accounts]);

  // Fetch assessments from API
  useEffect(() => {
    if (orgId) {
      fetchAssessments();
    }
  }, [orgId]);

  const fetchAssessments = async () => {
    setLoading(true);
    try {
      const response = await AssessmentService.list(orgId);
      setAssessments(response.data);
      setLoading(false);
    } catch (error) {
      console.error('Failed to fetch assessments:', error);
      setLoading(false);
    }
  };

  const handleStartAssessment = async () => {
    try {
      const response = await AssessmentService.create(orgId, {
        industry: 'Financial Services',
        assessmentPurpose: 'Business Email Compromise Risk',
        organisationScope: 'Entire Organisation',
      });
      setActiveAssessment(response.data);
      setCurrentView('wizard');
    } catch (error) {
      console.error('Failed to create assessment:', error);
    }
  };

  const handleSelectAssessment = (assessment: RiskAssessment) => {
    setActiveAssessment(assessment);
    setCurrentView('wizard');
  };

  const handleWizardFinish = (assessment: RiskAssessment) => {
    setActiveAssessment(assessment);
    setCurrentView('results');
    fetchAssessments();
  };

  const renderContent = () => {
    if (currentView === 'wizard' && activeAssessment) {
      return (
        <AssessmentWizard
          assessmentId={activeAssessment.id}
          orgId={orgId}
          onStepChange={() => {}}
          onFinish={handleWizardFinish}
        />
      );
    }

    if (currentView === 'results' && activeAssessment) {
      return <AssessmentResults assessment={activeAssessment} onBack={() => setCurrentView('list')} />;
    }

    return (
      <div className="max-w-7xl mx-auto px-4 py-8">
        <div className="flex items-center justify-between mb-8">
          <div>
            <Typography variant="h2" className="text-blue-600 font-bold">
              FAIR Risk Platform
            </Typography>
            {orgId && (
              <Badge variant="info">{orgId}</Badge>
            )}
          </div>
          <div className="flex items-center gap-4">
            {user && (
              <Typography variant="small" className="text-gray-600">
                {user.name || user.username}
              </Typography>
            )}
            <Button variant="outline" size="sm" onClick={() => instance.logoutRedirect()}>
              Sign Out
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map(i => (
              <Card key={i} className="animate-pulse">
                <CardContent>
                  <div className="h-4 bg-gray-200 rounded w-3/4 mb-2" />
                  <div className="h-4 bg-gray-200 rounded w-1/2 mb-2" />
                  <div className="h-4 bg-gray-200 rounded w-1/4" />
                </CardContent>
              </Card>
            ))}
          </div>
        ) : assessments.length === 0 ? (
          <Card className="text-center py-12">
            <CardContent>
              <Typography variant="large" className="mb-2">No assessments yet</Typography>
              <Typography variant="muted" className="mb-4">
                Create your first FAIR risk assessment
              </Typography>
              <Button variant="primary" onClick={handleStartAssessment}>
                + New Assessment
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {assessments.map(assessment => (
              <Card
                key={assessment.id}
                className="hover:shadow-md transition-shadow cursor-pointer"
                onClick={() => handleSelectAssessment(assessment)}
              >
                <CardHeader>
                  <CardTitle className="text-lg">{assessment.industry} - {assessment.assessmentPurpose}</CardTitle>
                  <CardDescription>{assessment.organisationScope}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between text-sm">
                    <Badge variant={getStatusVariant(assessment.status)}>{assessment.status}</Badge>
                    <Typography variant="small" className="text-gray-500">
                      Step {assessment.currentStep} of 6
                    </Typography>
                  </div>
                </CardContent>

                {/* Agent Assessment Integration */}
                {assessment.status === 'COMPLETED' && (
                  <AgentStatusDashboard assessmentId={assessment.id} />
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <AuthenticatedTemplate>
      <div className="min-h-screen bg-gray-50">
        <header className="bg-white border-b border-gray-200 sticky top-0 z-10">
          <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <Typography variant="h4" className="text-blue-600 font-bold">
                FAIR Risk Platform
              </Typography>
              {orgId && (
                <Badge variant="info">{orgId}</Badge>
              )}
            </div>
            <div className="flex items-center gap-4">
              {user && (
                <Typography variant="small" className="text-gray-600">
                  {user.name || user.username}
                </Typography>
              )}
              <Button variant="outline" size="sm" onClick={() => instance.logoutRedirect()}>
                Sign Out
              </Button>
            </div>
          </div>
        </header>
        <main className="flex-1">
          {renderContent()}
        </main>
      </div>
    </AuthenticatedTemplate>
  );
}

// ============================================================================
// Assessment Results Component (unchanged)
// ============================================================================
function AssessmentResults({ assessment, onBack }: { assessment: RiskAssessment; onBack: () => void }) {
  // ... (same as before)
}

// ============================================================================
// Helper Functions
// ============================================================================
function getStatusVariant(status: string): 'default' | 'success' | 'warning' | 'error' | 'info' {
  switch (status) {
    case 'COMPLETED': return 'success';
    case 'DRAFT': return 'default';
    case 'IN_PROGRESS': return 'warning';
    case 'FAILED': return 'error';
    default: return 'info';
  }
}

// ============================================================================
// Login Page (unchanged)
// ============================================================================
function LoginPage() {
  // ... (same as before)
}

function LoginComponent() {
  // ... (same as before)
}

// ============================================================================
// Main App Component
// ============================================================================
function AppRoutes() {
  const { instance, inProgress } = useMsal();

  if (inProgress !== 'none') {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/auth/callback" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <AuthenticatedTemplate>
            <AuthenticatedLayout />
          </AuthenticatedTemplate>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <MsalProvider instance={msalInstance}>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </MsalProvider>
    </QueryClientProvider>
  );
}