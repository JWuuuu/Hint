
/**
 * Older servers may omit the question class.
 */
export type SpreadRecommendationQuestionClass = typeof SpreadRecommendationQuestionClass[keyof typeof SpreadRecommendationQuestionClass];


export const SpreadRecommendationQuestionClass = {
  pastLove: 'pastLove',
  feelings: 'feelings',
  couple: 'couple',
  newLove: 'newLove',
  attraction: 'attraction',
  work: 'work',
  money: 'money',
  study: 'study',
  decision: 'decision',
  timing: 'timing',
  self: 'self',
  plan: 'plan',
  general: 'general',
  quick: 'quick',
} as const;
