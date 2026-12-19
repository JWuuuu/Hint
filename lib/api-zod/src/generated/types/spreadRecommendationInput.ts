import type { SpreadRecommendationInputLanguage } from './spreadRecommendationInputLanguage';

export interface SpreadRecommendationInput {
  /**
     * @minLength 1
     * @maxLength 1000
     */
  question: string;
  /**
     * @maxLength 200
     * @nullable
     */
  anonId?: string | null;
  language?: SpreadRecommendationInputLanguage;
}
