
export type SpreadRecommendationConfidence = typeof SpreadRecommendationConfidence[keyof typeof SpreadRecommendationConfidence];


export const SpreadRecommendationConfidence = {
  high: 'high',
  medium: 'medium',
  low: 'low',
} as const;
