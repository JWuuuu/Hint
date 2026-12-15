import {ease,blendPose,carryMotion,sampleGesture} from './motion.js';

export const dailyDeliveryDuration=1.35;
const landing=.99;
const mix=(a,b,t)=>t>=1?b:t<=0?a:a+(b-a)*t;
const frameMix=(a,b,t)=>Object.fromEntries(['x','y','width','height'].map(k=>[k,mix(a[k],b[k],t)]));
const carry=(values,velocity,time)=>{
  const u=Math.min(1,time/.22),d=.22*(u-2.5*u**4+3*u**5-u**6);
  return carryMotion(values,velocity,d);
};

export function sampleDailyDelivery({time,clock,source,card,home,aspect}){
  // Meet the letter beside its path, then settle into the existing header slot.
  const center=card.x+card.width/2;
  const watch={...home,x:center+card.width*.49-home.width/2,y:card.y+.09*card.height-home.height/2};
  const entry=ease(time/.34),rest=ease((time-.62)/(landing-.62));
  const actor=frameMix(frameMix(carry(source.actor,source.velocity?.actor,time),watch,entry),home,rest);

  // Rigid sealed paper in screen space. Only the centre travels, never the scale.
  const fall=ease((time-.24)/(landing-.24));
  const width=.57*card.width,height=width*aspect*.66;
  const x=center-card.width*(1-fall)*(.32+.62*fall);
  const y=card.y+card.height*mix(-.15,.5,fall);
  const point=(u,v)=>[x+(u-.5)*width,y+(v-.5)*height];
  const handoff=ease((time-landing)/(dailyDeliveryDuration-landing));

  // The existing nod includes a blink. Its low point coincides with landing.
  const gestureTime=Math.max(0,Math.min(2.3,(time-.75)*3.85));
  const nod=sampleGesture('nod',gestureTime);
  const track=1-ease((time-landing)/.34);
  nod.gazeX=(x-actor.x-actor.width/2)/card.width*track;
  nod.gazeY=Math.tanh((y-actor.y-actor.height/2)*5/card.height)*track;
  nod.headYaw+=nod.gazeX*.28;
  nod.headPitch+=nod.gazeY*.21;
  nod.y+=Math.sin(clock*1.3)*.0035;
  nod.roll+=Math.sin(clock*.9)*.004;
  const pose=blendPose(carry(source.pose,source.velocity?.pose,time),nod,entry);
  const fromLook=carry(source.look,source.velocity?.look,time);
  const look={x:mix(fromLook.x,nod.gazeX,entry),y:mix(fromLook.y,nod.gazeY,entry)};
  return {pose,look,actor,gesture:'nod',gestureTime,letter:'delivered',
    letterScene:{point,opening:0,opacity:ease((time-.34)/.19),envelopeOpacity:1-handoff,handoff},
    phase:time>=dailyDeliveryDuration?'ready':time<landing?'descending':'landed'};
}
