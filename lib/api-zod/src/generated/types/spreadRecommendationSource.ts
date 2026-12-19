
export type SpreadRecommendationSource = typeof SpreadRecommendationSource[keyof typeof SpreadRecommendationSource];


export const SpreadRecommendationSource = {
  api: 'api',
  local: 'local',
} as const;
