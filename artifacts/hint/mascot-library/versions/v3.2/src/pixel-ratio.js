// How many canvas pixels Hint gets per CSS pixel. iPhones are 3x; a lower cap
// draws Hint small and stretches the result, which reads as blur. Above 3x the
// extra pixels cost memory and frame time without a visible gain.
export const MAX_PIXEL_RATIO=3;

export function canvasPixelRatio(devicePixelRatio){
  if(!Number.isFinite(devicePixelRatio)||devicePixelRatio<1)return 1;
  return Math.min(devicePixelRatio,MAX_PIXEL_RATIO);
}
