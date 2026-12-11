import {clamp} from './motion.js';

/**
 * Where Hint looks when a finger touches the screen: toward the finger, as a
 * direction from -1 to 1 on each axis. `hint` is her box in px, `point` the touch.
 * A touch on her own face is {0,0} (she looks at the person). A touch more than
 * 60% of the screen height away is not about her: null.
 */
export function touchLook(hint,point,screen){
  if(!(hint.width>0)||!(hint.height>0))return null;
  const dx=point.x-(hint.left+hint.width/2),dy=point.y-(hint.top+hint.height/2),far=Math.hypot(dx,dy);
  if(far>screen.height*.6)return null;
  if(far<=Math.min(hint.width,hint.height)*.3)return {x:0,y:0};
  // Full turn of the eyes at about one and a half of her own widths away.
  const reach=Math.max(hint.width*1.5,60);
  return {x:clamp(dx/reach,-1,1),y:clamp(dy/reach,-1,1)};
}
