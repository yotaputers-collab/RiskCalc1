import React from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar,
} from 'recharts';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Typography, Button } from '@/components/ui';
import { SimulationResult } from '@/services/api';

// ============================================================================
// Simulation Results Dashboard Component
// ============================================================================
export function SimulationResults({ simulation, onBack }: { simulation: SimulationResult; onBack: () => void }) {
  // Create distribution data for histogram
  const distributionData = simulation.distribution.map((ale, i) => ({
    bin: i,
    value: ale,
  }));

  const chartData = simulation.distribution.length
    ? simulation.distribution.map((value, i) => ({
        id: i,
        value,
      }))
    : [];

  // Calculate stats
  const mean = simulation.ale;
  const min = simulation.aleMin;
  const max = simulation.aleMax;
  const median = simulation.distribution.length
    ? simulation.distribution[Math.floor(simulation.distribution.length / 2)]
    : 0;

  const formatCurrency = (value: number) => `₦${value.toLocaleString()}`;

  return (
    <div className="max-w-7xl mx-auto px-4 py-8">
      {/* Header */}
      <div className="flex items-center justify-between mb-8">
        <Button variant="outline" size="sm" onClick={onBack}>
          ← Back to Assessment
        </Button>
        <div className="flex items-center gap-4">
          <Typography variant="small" className="text-gray-500">
            Iterations: {simulation.iterations}
          </Typography>
          <Typography variant="small" className="text-green-600 font-medium">
            ✓ Completed
          </Typography>
        </div>
      </div>

      <Typography variant="h2" className="mb-2">
        Monte Carlo Simulation Results
      </Typography>
      <Typography variant="muted" className="mb-8">
        {simulation.simulationId} • Simulation completed successfully
      </Typography>

      {/* Key Metrics */}
      <div className="grid gap-4 md:grid-cols-4 mb-8">
        <Card>
          <CardContent className="p-6">
            <Typography variant="small" className="text-gray-500">Expected ALE (Mean)</Typography>
            <Typography variant="h2" className="text-blue-600">{formatCurrency(mean)}</Typography>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <Typography variant="small" className="text-gray-500">Median ALE</Typography>
            <Typography variant="h2" className="text-purple-600">{formatCurrency(median)}</Typography>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <Typography variant="small" className="text-gray-500">95th Percentile</Typography>
            <Typography variant="h2" className="text-orange-600">{formatCurrency(Math.max(min, 0))}</Typography>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-6">
            <Typography variant="small" className="text-gray-500">99th Percentile</Typography>
            <Typography variant="h2" className="text-red-600">{formatCurrency(Math.max(max, 0))}</Typography>
          </CardContent>
        </Card>
      </div>

      {/* ALE Distribution Chart */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>ALE Distribution</CardTitle>
          <CardDescription>
            Monte Carlo simulation results across {simulation.iterations} iterations
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-96">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 5, right: 5, left: 5, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="id" hide />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="value"
                  stroke="#2563eb"
                  strokeWidth={2}
                  dot={false}
                  name="ALE"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Projection Section */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Projected Risk & Mitigation</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <Typography variant="small" className="text-gray-500 mb-1">Expected Loss Value</Typography>
              <Typography variant="h3">{formatCurrency(simulation.projection.expectedLoss)}</Typography>
            </div>
            <div>
              <Typography variant="small" className="text-gray-500 mb-1">Final Risk Score</Typography>
              <Typography variant="h3">{simulation.projection.finalRiskScore} / 10</Typography>
            </div>
          </div>
        </div>
      </Card>

      {/* Mitigation Actions */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Mitigation Analysis</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="flex justify-between">
                <Typography variant="small">Mitigation Cost</Typography>
                <Typography variant="small">₦{simulation.projection.mitigationCost.toLocaleString()}</Typography>
              </div>
              <div className="flex justify-between">
                <Typography variant="small">Mitigation ROI</Typography>
                <Typography variant="small">{simulation.projection.roi}%</Typography>
              </div>
              <div className="flex justify-between">
                <Typography variant="small">Net Expected Savings</Typography>
                <Typography variant="small text-green-600">
                  ₦{(simulation.projection.expectedLoss - simulation.projection.mitigationCost).toLocaleString()}
                </Typography>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Next Steps</CardTitle>
          </CardHeader>
          <CardContent>
            <Typography variant="small" className="text-gray-600 mb-3">
              Recommended actions based on simulation and AI analysis:
            </Typography>
            <div className="space-y-2">
              <Button variant="outline" size="sm" className="w-full">
                Implement DLP Controls
              </Button>
              <Button variant="outline" size="sm" className="w-full">
                Enhance Email Security
              </Button>
              <Button variant="outline" size="sm" className="w-full">
                Schedule Executive Review
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}