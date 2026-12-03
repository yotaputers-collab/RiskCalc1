import { AIService, AISuggestion } from './api';

class AISuggestionService {
  async getSuggestions(
    step: number,
    assessmentId: string,
    currentValues: any
  ): Promise<AISuggestion[]> {
    const response = await AIService.suggest(step, assessmentId, currentValues);
    return response.data.suggestions || [];
  }

  async acceptSuggestion(
    suggestion: AISuggestion,
    onApply: (suggestion: AISuggestion) => void
  ): Promise<void> {
    onApply(suggestion);
    // In production, this would update the assessment state via API
  }

  async dismissSuggestion(suggestion: AISuggestion): Promise<void> {
    // In production, this would log the dismissal for analytics
  }
}

export const aiSuggestionService = new AISuggestionService();