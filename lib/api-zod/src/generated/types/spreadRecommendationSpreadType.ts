
export type SpreadRecommendationSpreadType = typeof SpreadRecommendationSpreadType[keyof typeof SpreadRecommendationSpreadType];


export const SpreadRecommendationSpreadType = {
  single: 'single',
  three: 'three',
  relationship: 'relationship',
  futureLover: 'futureLover',
  peachBlossom: 'peachBlossom',
  reconciliation: 'reconciliation',
  trueHeart: 'trueHeart',
  loveTree: 'loveTree',
  xRelationship: 'xRelationship',
} as const;
