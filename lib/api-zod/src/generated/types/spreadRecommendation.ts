import type { SpreadRecommendationConfidence } from './spreadRecommendationConfidence';
import type { SpreadRecommendationQuestionClass } from './spreadRecommendationQuestionClass';
import type { SpreadRecommendationSource } from './spreadRecommendationSource';
import type { SpreadRecommendationSpreadType } from './spreadRecommendationSpreadType';

export interface SpreadRecommendation {
  /** Older servers may omit the question class. */
  questionClass?: SpreadRecommendationQuestionClass;
  spreadType: SpreadRecommendationSpreadType;
  /**
     * @minLength 1
     * @maxLength 420
     */
  reason: string;
  /**
     * @minLength 1
     * @maxLength 120
     */
  focusLabel: string;
  confidence: SpreadRecommendationConfidence;
  source: SpreadRecommendationSource;
}
