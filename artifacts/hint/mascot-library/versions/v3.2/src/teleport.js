import {clamp,ease} from './motion.js';

// Hint does not travel across the screen in front of the person. A small portal
// opens under her, she drops in, and a second portal opens at her new place and
// she comes out of it. Places are {x,y,width}: centre and width as shares of the
// screen, the same units the scene director uses.

export const TELEPORT_OUT=.26,TELEPORT_IN=.36,TELEPORT_DURATION=TELEPORT_OUT+TELEPORT_IN;
/** The most one drawn frame may advance a teleport, so a stalled frame cannot skip it. */
export const TELEPORT_STEP=1/24;
/** The rim sits at her feet: this share of her height below her centre. */
const FEET=.39;
/** Portal width as a share of her width. */
const RIM=.78;
/** The hop above her resting place as she clears the rim, as a share of her height. */
export const HOP=.04;
/** Her toes reach a little below the rim line while she stands. */
const TOES=.16;

/**
 * The rule for when a change of place is a teleport. Tune it here.
 * She teleports when she would have to cross more than three quarters of her own
 * width, or when her size changes a lot (the dock perch to the Ask stage). A nudge
 * of a few pixels between two pages that share her corner stays a small settle.
 */
export function shouldTeleport(from,to,aspect){
  const reach=Math.hypot(to.x-from.x,(to.y-from.y)/aspect);
  const larger=Math.max(from.width,to.width),smaller=Math.min(from.width,to.width);
  return reach>larger*.75||larger/smaller>1.6;
}

const easeIn=value=>clamp(value)**2;
const easeOut=value=>1-(1-clamp(value))**3;
// A large Hint (the Ask stage, the voice screen) would need a hole a third of the
// screen wide. Past 30% of the screen the rim grows more slowly, and she narrows
// to fit it as she passes through.
const rimWidth=width=>RIM*(width<=.3?width:.3+(width-.3)*.4);
const rimOf=(place,aspect)=>({x:place.x,y:place.y+place.width*aspect*FEET,width:rimWidth(place.width)});
/** Her box when `below` of her (0 standing on the rim, 1 entirely under it) has passed through. */
function passing(place,below,aspect,lift=0){
  const squeeze=rimWidth(place.width)/(RIM*place.width);
  const width=place.width*(1-(1-squeeze)*clamp(below)),height=width*aspect;
  return {x:place.x,y:place.y+place.width*aspect*FEET-height*FEET+below*height*(.5+FEET)-lift,width};
}

/**
 * One moment of a teleport. `from` or `to` may be null: she only leaves, or only
 * arrives. Returns null once there is nothing left to show.
 * actor: where to draw her. portal: the rim, how open it is (0..1), and `clip`,
 * the line below which she is hidden.
 */
export function sampleTeleport(from,to,seconds,aspect){
  if(seconds<TELEPORT_OUT&&from){
    const u=clamp(seconds/TELEPORT_OUT),height=from.width*aspect,rim=rimOf(from,aspect);
    return {phase:'out',actor:passing(from,easeIn((u-.12)/.76),aspect),
      portal:{phase:'out',...rim,open:Math.min(ease(u/.2),1-ease((u-.86)/.14)),clip:rim.y+(1-ease(u/.2))*height*TOES}};
  }
  const v=(seconds-TELEPORT_OUT)/TELEPORT_IN;
  if(!to||v>=1&&seconds>TELEPORT_DURATION)return null;
  const height=to.width*aspect,rim=rimOf(to,aspect);
  if(v<0)return {phase:'in',actor:passing(to,1,aspect),portal:{phase:'in',...rim,open:0,clip:rim.y}};
  // A small hop above her resting place as she clears the rim, settled by the end.
  const hop=Math.sin(Math.PI*clamp((v-.55)/.45))*height*HOP;
  const closing=ease((v-.72)/.28);
  return {phase:'in',actor:passing(to,1-easeOut((v-.1)/.62),aspect,hop),
    portal:{phase:'in',...rim,open:Math.min(ease(v/.18),1-closing),clip:rim.y+closing*height*TOES}};
}
