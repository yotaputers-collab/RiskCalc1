import { z } from 'zod';

// Validation schemas
const TEFDataSchema = z.object({
  min: z.number().int().positive(),
  likely: z.number().int().positive(),
  max: z.number().int().positive(),
});

const VulnerabilityDataSchema = z.object({
  min: z.number().int().positive(),
  likely: z.number().int().positive(),
  max: z.number().int().positive(),
  threatCapability: z.string().min(1),
});

const LossMagnitudeDataSchema = z.object({
  min: z.number().int().positive(),
  likely: z.number().int().positive(),
  max: z.number().int().positive(),
  lossEventType: z.string().min(1),
});

const ControlsDataSchema = z.object({
  mfaEnabled: z.boolean(),
  emailFiltering: z.boolean(),
  edrEnabled: z.boolean(),
  dlpEnabled: z.boolean(),
  sandboxing: z.boolean(),
  zeroTrust: z.boolean(),
});

const SimulationDataSchema = z.object({
  iterations: z.number().int().min(1).max(10000),
});

const AssessmentUpdateBodySchema = z.object({
  step: z.enum(['1', '2', '3', '4', '5', '6']),
  data: z.object({
    tef: TEFDataSchema.optional(),
    vulnerability: VulnerabilityDataSchema.optional(),
    lossMagnitude: LossMagnitudeDataSchema.optional(),
    controls: ControlsDataSchema.optional(),
    simulation: SimulationDataSchema.optional(),
  }),
});

const SimulationStartBodySchema = z.object({
  iterations: SimulationDataSchema,
});

export const validationSchemas = {
  AssessmentUpdateBodySchema,
  SimulationStartBodySchema,
};