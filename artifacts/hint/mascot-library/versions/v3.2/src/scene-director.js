import {clamp,ease,gestures,sampleActivity,sampleGesture,neutralPose,idleBlink,blendPose,samplePaws,blendPaws,pawVelocity,carryMotion} from './motion.js';
import {applyJourneyReaction,sampleEntrance,entranceTiming,WAVE_START,ENTRANCE_END} from './entrance-motion.js';
import {sampleDailyDelivery,dailyDeliveryDuration} from './daily-delivery-motion.js';
import {createGestureCoordinator} from './gesture-coordinator.js';
import {shouldTeleport,sampleTeleport,TELEPORT_OUT,TELEPORT_STEP} from './teleport.js';

export function describeHintContext(context) {
  const voice=context.room==='voice';
  const speaking=['voice','ask','tarot'].includes(context.room)&&context.phase==='speaking'&&Boolean(context.audioPlaying);
  let activity='idle';
  if(voice){
    if(context.phase==='listening')activity='listening';
    else if(context.phase==='thinking')activity='thinking';
    else if(context.phase==='speaking'&&context.audioPlaying)activity='speaking';
    else if(['starting','preparing','speaking'].includes(context.phase))activity='waiting';
  }else if(speaking)activity='speaking';
  else if(context.phase==='listening')activity='listening';
  else if(context.phase==='thinking')activity='thinking';
  else if(context.typing&&context.phase!=='error')activity='typing';
  else if(context.room==='home'&&context.resting&&['idle','reading'].includes(context.phase))activity='sitting';
  else if(context.phase==='reading')activity='reading';
  else if(['waiting','starting','preparing','speaking'].includes(context.phase)||context.hasMessages||context.typing)activity='waiting';
  const placement=context.room==='away'?'away':voice?'voice':context.room==='profile'||context.hasMessages||context.keyboardOpen?'avatar':'welcome';
  return {activity,placement,frozen:voice&&context.phase==='paused',speaking};
}

// Reactions follow observable UI events, never guesses about the reader's mood.
export function gestureForContext(previous, next) {
  if (next.room === 'away' || next.room === 'welcome' || next.room === 'profile') return null;
  if (next.phase === 'error' && (previous.room !== next.room || previous.phase !== 'error')) return 'reassure';
  if (previous.room === next.room && previous.phase === 'thinking' && next.phase === 'reading') return 'acknowledge';
  if (next.room === 'home' && previous.room === 'home' && previous.revealing && !next.revealing && next.phase === 'reading') return 'present-card';
  if (previous.room !== next.room && next.phase === 'idle' && !next.hasMessages) return 'welcome-back';
  return null;
}

const sceneTargets={
  welcome:{x:.5,y:.415,width:.82},avatar:{x:.16,y:.142,width:.26},
  voice:{x:.5,y:.4,width:.86},away:{x:1.3,y:.23,width:.58}
};
// Clear of any status bar or notch: above this line only a slot vouches for the space.
const TOP_MARGIN=.1;
const drift=(seconds,duration=.22)=>{
  const u=clamp(seconds/duration);
  return duration*(u-2.5*u**4+3*u**5-u**6);
};
const numericMix=(a,b,t)=>a+(b-a)*t;

export function createHintSceneDirector(options={}) {
  const now=options.now||(()=>performance.now()),coordinator=createGestureCoordinator(now);
  let context={room:'ask',phase:'idle',hasMessages:false,keyboardOpen:false,typing:false,audioPlaying:false,...options.context};
  let description=describeHintContext(context),clock=0,manualPaused=false,reduced=false,visible=true,speed=1,destroyed=false;
  let activity={id:description.activity,start:0},gesture=null,reaction=null,nextWink='wink-left',poseTransition=null,queuedGesture=null;
  let placement=description.placement,actorFrom={x:1.24,y:.22,width:.58},actorVelocity={x:0,y:0,width:0},actorAt=0,actorDuration=.95;
  let actorTarget={...sceneTargets[placement]},anchored=false,aspect=.5,look={x:0,y:0,targetX:0,targetY:0,turn:0,targetTurn:0};
  let accentsVisible=true,entry=true;
  let introduction=null,introExit=null,introduced=false,letter='delivered';
  let delivery=null,pawTransition=null,greeted=false;
  // A change of place in progress: {from,to,elapsed}. Either end may be null (she only arrives or only leaves).
  // It keeps its own clock: a page change can stall the screen for a moment, and a
  // stalled frame must not swallow the whole passage (see TELEPORT_STEP).
  let teleport=null;
  const teleporting=()=>teleport?sampleTeleport(teleport.from,teleport.to,teleport.elapsed,aspect):null;
  // A tab change she stays in place for: one small nod and a glance toward the tab. {start,direction}
  let nod=null;
  const NOD=.34;
  // The existing yawn has a closed-eye pose just before she lifts her head.
  // Hold it without requesting more frames. The motion catalogue still plays the full clip.
  const DOZE_AT=3.7;
  const dozing=()=>Boolean(gesture?.doze&&clock>=gesture.start+DOZE_AT);
  const offScreen=place=>place.x-place.width/2>=1||place.x+place.width/2<=0;

  function cancelGestures(){
    if(destroyed)return;
    queuedGesture=null;
    // The approved introduction and finite paper delivery retain their own clocks.
    if(gesture||reaction){
      const source=visible&&!reduced?capturePose(true):null;
      const paws=source&&options.pawGeometry?captureDeliverySource():null;
      gesture=null;reaction=null;
      poseTransition=source?{...source,at:clock,duration:.26}:null;
      pawTransition=paws?{paws:paws.paws,velocity:paws.pawVelocity,at:clock,duration:.26}:null;
    }
  }

  function captureDeliverySource(){
    const source=sample(),now=clock,elapsed=delivery?.time,epsilon=1e-5;
    clock=Math.max(0,now-epsilon);
    if(delivery?.ready&&!delivery.done)delivery.time=Math.max(0,elapsed-epsilon);
    const previous=sample();clock=now;if(delivery)delivery.time=elapsed;
    source.velocity=Object.fromEntries(['actor','pose','look'].map(part=>[part,
      Object.fromEntries(Object.keys(source[part]).map(key=>[key,now>0?(source[part][key]-previous[part][key])/epsilon:0]))]));
    if(source.paws)source.pawVelocity=pawVelocity(source.paws,previous.paws,epsilon);
    return source;
  }

  function deliveryFrame(){
    if(!delivery||!delivery.ready||delivery.done||!options.letterGeometry)return null;
    const home={x:actorTarget.x-actorTarget.width/2,y:actorTarget.y-actorTarget.width*aspect/2,width:actorTarget.width,height:actorTarget.width*aspect};
    return sampleDailyDelivery({time:delivery.time,clock,source:delivery.source,card:delivery.card,home,aspect,geometry:options.letterGeometry});
  }
  function finishDelivery(){
    const frame=deliveryFrame()?captureDeliverySource():null;
    if(frame){
      actorFrom={x:frame.actor.x+frame.actor.width/2,y:frame.actor.y+frame.actor.height/2,width:frame.actor.width};
      actorVelocity={x:frame.velocity.actor.x+frame.velocity.actor.width/2,y:frame.velocity.actor.y+frame.velocity.actor.height/2,width:frame.velocity.actor.width};actorAt=clock;actorDuration=.65;
      poseTransition={pose:frame.pose,velocity:frame.velocity.pose,at:clock,duration:.65};
      if(frame.paws)pawTransition={paws:frame.paws,velocity:frame.pawVelocity,at:clock,duration:.65};
    }
    if(delivery)delivery.done=true;
    letter='delivered';
  }

  function beginIntroduction(){
    if(introduced)return;
    introduced=true;entry=false;letter='held';gesture=null;poseTransition=null;
    introduction={at:clock,offset:context.introduction===false?WAVE_START:0,shortFlight:context.shortFlight};
    if(reduced||(context.shortFlight===false&&context.introduction===false))introduction=null;
  }
  function introAt(time){
    if(!introduction)return null;
    const elapsed=Math.max(0,time-introduction.at);
    if(!introduction.shortFlight||introduction.offset)return sampleEntrance(elapsed+introduction.offset);
    // Shorten only the sky before the peek. The jump, landing and greeting keep their timing.
    const flight=.52;
    const sky=Math.min(elapsed,flight)*entranceTiming.flight/flight;
    return sampleEntrance(sky+Math.max(0,elapsed-flight));
  }
  function introActor(time){
    const scene=introAt(time),a=scene.actor,scale=actorTarget.width/.8;
    return {x:actorTarget.x+(a.x-.5)*scale,y:actorTarget.y+(a.y-.505)*scale*aspect*2,width:a.width*scale};
  }

  function poseAt(time){
    if(introduction){
      const scene=introAt(time),pose=scene.pose;
      pose.y-=Math.sin(scene.time*1.3)*.0035*(1-pose.engage*.8);
      return ambientPose(pose,time);
    }
    const elapsed=Math.max(0,time-activity.start);
    let pose=ambientPose(gesture?sampleGesture(gesture.id,Math.max(0,time-gesture.start)):sampleActivity(activity.id,elapsed),time);
    if(poseTransition){
      const t=Math.max(0,time-poseTransition.at),u=ease(t/poseTransition.duration),from=carryMotion(poseTransition.pose,poseTransition.velocity,drift(t));
      if(from.pawWave>0)from.waveTime=Math.min(4.5,poseTransition.pose.waveTime+t);
      pose=blendPose(from,pose,u);
      // Clip clocks are not pose coordinates. Replaying a wave must not sweep
      // backward through its drawings; its captured silhouette blends separately.
      if(pawTransition&&gesture?.id==='welcome')pose.waveTime=Math.max(0,time-gesture.start);
    }
    if(!description.speaking)pose.speech=0;
    return pose;
  }
  function ambientPose(pose,time){
    const blink=reduced?0:idleBlink(time)*(gesture?1-pose.engage:1);
    pose.eyeLeft=Math.max(pose.eyeLeft,blink);pose.eyeRight=Math.max(pose.eyeRight,blink);
    if(!reduced){const quiet=1-pose.engage*.8;pose.y+=Math.sin(time*1.3)*.0035*quiet;pose.roll+=Math.sin(time*.9)*.004*quiet;}
    return pose;
  }
  function withPaws(frame,transition=pawTransition,elapsed=transition?clock-transition.at:0){
    const bundle=options.pawGeometry;
    if(!bundle)return frame;
    frame.paws=samplePaws(bundle.letterGeometry,frame.gesture,frame.gestureTime,frame.letter,bundle.expressionGeometry,frame.pose,bundle.geometry);
    if(transition&&elapsed<transition.duration)frame.paws=blendPaws(transition.paws,frame.paws,ease(elapsed/transition.duration),transition.velocity,Math.max(0,elapsed));
    return frame;
  }
  function actorAtTime(time){
    if(introduction)return introActor(time);
    const passage=teleporting();
    if(passage)return passage.actor;
    const t=Math.max(0,time-actorAt),u=ease(t/actorDuration),out={};
    for(const key of ['x','y','width'])out[key]=numericMix(actorFrom[key]+actorVelocity[key]*drift(t),actorTarget[key],u);
    const distance=Math.hypot(actorTarget.x-actorFrom.x,actorTarget.y-actorFrom.y);
    // Near the top edge the arc never lifts Hint above the higher of its two
    // places, so a glide along a header stays on the screen. Lower down, where
    // there is room, the arc keeps its lift.
    const ceiling=Math.min(actorFrom.y-actorFrom.width*aspect/2,actorTarget.y-actorTarget.width*aspect/2,TOP_MARGIN)+out.width*aspect/2;
    out.y=Math.max(out.y-Math.min(.05,distance*.09)*Math.sin(Math.PI*u),Math.min(out.y,ceiling));
    return out;
  }
  function capturePose(includeReaction=false){
    const at=time=>includeReaction&&reaction?applyJourneyReaction(poseAt(time),{...reaction,time:Math.max(0,time-reaction.start)}):poseAt(time);
    const epsilon=includeReaction?1e-5:.001;
    const pose=at(clock),previous=at(Math.max(0,clock-epsilon)),velocity={};
    for(const key of Object.keys(pose))velocity[key]=poseTransition&&Math.abs(clock-poseTransition.at)<1e-8?poseTransition.velocity[key]:clock>0?(pose[key]-previous[key])/epsilon:0;
    return {pose,velocity};
  }
  function changeActivity(id,duration=.65,force=false){
    if(activity.id===id&&!force)return false;
    const source=capturePose();
    activity={id,start:clock};gesture=null;
    poseTransition=reduced?null:{...source,at:clock,duration};
    return true;
  }
  function changePlacement(next){
    if(placement===next)return;
    // Once the app supplies a slot, its measured position owns the destination.
    // Keyboard and voice state changes must not detour through a library default.
    if(anchored&&next!=='away'&&placement!=='away'){placement=next;return;}
    const current=actorAtTime(clock),previous=actorAtTime(Math.max(0,clock-.001));
    if(introduction||Math.abs(clock-actorAt)>1e-8)actorVelocity=Object.fromEntries(Object.keys(current).map(key=>[key,clock>0?(current[key]-previous[key])/.001:0]));
    actorFrom=current;actorTarget={...sceneTargets[next]};actorAt=clock;actorDuration=next==='away'?.55:.85;placement=next;
    // Leaving a page with no place for her: she drops into a portal instead of flying off the side.
    if(next==='away'&&anchored&&!entry&&!reduced&&!introduction&&!introExit&&!offScreen(current)){
      teleport=teleport?{...teleport,to:null}:{from:current,to:null,elapsed:0};
      actorFrom={...actorTarget};actorVelocity={x:0,y:0,width:0};actorAt=clock-actorDuration;
    }
    if(reduced){teleport=null;actorFrom={...actorTarget};actorVelocity={x:0,y:0,width:0};actorAt=clock-actorDuration;}
  }
  function leaveIntroduction(){
    if(!introduction)return;
    const source=capturePose(),current=actorAtTime(clock),previous=actorAtTime(Math.max(0,clock-.001)),scene=introAt(clock);
    introExit={scene,at:clock,maskY:actorTarget.y+(scene.maskY-.505)*actorTarget.width/.8*aspect*2,
      logo:{x:actorTarget.x,y:actorTarget.y-.025*actorTarget.width/.8*aspect*2,width:actorTarget.width*140/312}};
    actorVelocity=Object.fromEntries(Object.keys(current).map(key=>[key,clock>0?(current[key]-previous[key])/.001:0]));
    introduction=null;actorFrom=current;actorTarget={...current};actorAt=clock;actorDuration=.85;
    poseTransition={...source,at:clock,duration:.85};
  }
  function snapshot(){
    return {context:{...context},activity:activity.id,activityTime:Math.max(0,clock-activity.start),clock,
      phase:delivery&&!delivery.done?'delivery':introduction?'introduction':gesture?'gesture':poseTransition?'entering':entry?'arriving':'holding',placement,letter,
      gesture:gesture?.id??null,reaction:reaction?.id??null,dozing:dozing(),paused:manualPaused||description.frozen||dozing(),
      reducedMotion:reduced,visible,speed,transitioning:!reduced&&(Boolean(introduction)||Boolean(poseTransition)||Boolean(teleport)||clock-actorAt<actorDuration-1e-8),
      speaking:description.speaking,accentsVisible,destroyed};
  }
  function sample(){
    const delivering=deliveryFrame();
    const deliveryState=delivery?{key:delivery.key,phase:delivery.done?'ready':delivering?.phase??'loading',time:delivery.time,handoff:delivery.done?1:delivering?.letterScene?.handoff??0}:null;
    if(delivering){
      const {actor,pose,look,letterScene,gesture,gestureTime,letter:held}=delivering;
      const source=delivery.source;
      return withPaws({state:snapshot(),pose,actor,look,letter:held,letterScene,gesture,gestureTime,intro:null,delivery:deliveryState,
        shadow:{x:actor.x+actor.width/2,y:actor.y+actor.height*.89,width:actor.width*.29,opacity:1}},
        source.paws?{paws:source.paws,velocity:source.pawVelocity,duration:.65}:null,delivery.time);
    }
    const state=snapshot(),pose=poseAt(clock),actor=actorAtTime(clock),intro=introAt(clock),passage=intro?null:teleporting();
    let result=applyJourneyReaction(pose,reaction?{...reaction,time:clock-reaction.start}:null);
    if(entry&&!reduced){
      const landing=ease((clock-.65)/.3)*(1-ease((clock-.95)/.25));
      result={...result,squash:result.squash+.011*landing,scarfLag:-.12*Math.sin(Math.PI*ease(clock/.95))};
    }
    if(!accentsVisible){result.question=0;result.sparkles=0;}
    let glance=0;
    if(nod){
      const swing=Math.sin(Math.PI*clamp((clock-nod.start)/NOD));
      result={...result,headPitch:result.headPitch+.14*swing,head:result.head+.18*swing,y:result.y+.004*swing};
      glance=nod.direction*.55*swing;
    }
    const follow=clamp(1-result.engage)*.28;
    // A finger on the screen turns her head a little toward it, not only her eyes.
    if(look.turn>1e-4){const turn=clamp(1-result.engage)*look.turn;result={...result,headYaw:result.headYaw+look.x*.16*turn,headPitch:result.headPitch+look.y*.1*turn};}
    const frame={x:actor.x-actor.width/2,y:actor.y-actor.width*aspect/2,width:actor.width,height:actor.width*aspect};
    let introductionFrame=intro?{...intro,maskY:actorTarget.y+(intro.maskY-.505)*actorTarget.width/.8*aspect*2,
      logo:{x:actorTarget.x,y:actorTarget.y-.025*actorTarget.width/.8*aspect*2,width:actorTarget.width*140/312}}:null;
    if(!intro&&introExit){
      const elapsed=clock-introExit.at,source=introExit.scene;
      introductionFrame={...source,phase:'moving-to-profile',time:source.time+elapsed,
        skyFade:numericMix(source.skyFade,1,ease(elapsed/.3)),logoOpacity:source.logoOpacity*(1-ease(elapsed/.22)),bubble:source.bubble*(1-ease(elapsed/.16)),
        actor:{opacity:numericMix(source.actor.opacity,1,ease(elapsed/.3)),front:source.actor.front||frame.y+frame.height*.62<introExit.maskY},
        maskY:introExit.maskY,logo:introExit.logo};
    }
    return withPaws({state,pose:result,actor:frame,letter,intro:introductionFrame,delivery:deliveryState,portal:passage?.portal??null,
      look:{x:result.gazeX+look.x*follow+glance,y:result.gazeY+look.y*follow},
      gesture:intro?.gesture??gesture?.id??activity.id,gestureTime:intro?.gestureTime??(gesture?clock-gesture.start:clock-activity.start),
      shadow:{x:actor.x,y:frame.y+frame.height*.89,width:actor.width*.29,opacity:passage?0:placement==='away'?1-ease((clock-actorAt)/actorDuration):ease(clock/.8)}});
  }
  const api={
    setDelivery(value){
      if(destroyed)return;
      if(!value){finishDelivery();delivery=null;return;}
      if(delivery?.key!==value.key){
        finishDelivery();delivery=null;
        const source=captureDeliverySource();
        gesture=null;reaction=null;queuedGesture=null;entry=false;
        delivery={...value,source,time:0,done:false};
      }else {
        if(!delivery.ready&&value.ready)delivery.source=captureDeliverySource();
        Object.assign(delivery,{card:value.card,ready:value.ready});
      }
      if(value.done||reduced||!options.letterGeometry)finishDelivery();
    },
    setAnchor(anchor,{followLayout=false}={}){
      if(destroyed||!anchor||!['x','y','width'].every(key=>Number.isFinite(anchor[key]))||anchor.width<=0)return false;
      // Her first place after launch is an arrival of its own, not a change of place.
      const settled=anchored&&!entry;
      anchored=true;
      if(['x','y','width'].every(key=>Math.abs(anchor[key]-actorTarget[key])<1e-7))return false;
      if(followLayout){
        // The page moved under her: both ends of a teleport in progress ride along.
        if(teleport)for(const place of [teleport.from,teleport.to])if(place)for(const key of ['x','y','width'])place[key]+=anchor[key]-actorTarget[key];
        for(const key of ['x','y','width']){actorFrom[key]+=anchor[key]-actorTarget[key];actorTarget[key]=anchor[key];}
      }else if(teleport&&!reduced){
        // A newer destination during a teleport: she comes out at the newest place.
        teleport.to={...anchor};actorFrom={...anchor};actorTarget={...anchor};
      }else if(settled&&!reduced&&!introduction&&!introExit&&!(delivery&&!delivery.done)&&(offScreen(actorAtTime(clock))||shouldTeleport(actorAtTime(clock),anchor,aspect))){
        const here=actorAtTime(clock),arriving=offScreen(here);
        teleport={from:arriving?null:here,to:{...anchor},elapsed:arriving?TELEPORT_OUT:0};
        actorFrom={...anchor};actorTarget={...anchor};actorVelocity={x:0,y:0,width:0};actorAt=clock-actorDuration;
      }else{
        const current=actorAtTime(clock),previous=actorAtTime(Math.max(0,clock-.001));
        if(introduction||Math.abs(clock-actorAt)>1e-8)actorVelocity=Object.fromEntries(Object.keys(current).map(key=>[key,clock>0?(current[key]-previous[key])/.001:0]));
        const distance=Math.hypot(anchor.x-current.x,(anchor.y-current.y)/aspect);
        actorFrom=current;actorTarget={...anchor};actorAt=clock;
        actorDuration=clamp(.38+distance*.45+Math.abs(anchor.width-current.width)*.25,.38,.72);
      }
      if(reduced){teleport=null;actorFrom={...actorTarget};actorVelocity={x:0,y:0,width:0};actorAt=clock-actorDuration;}
      return true;
    },
    setContext(next){
      if(destroyed)return false;
      const merged={...context,...next};
      if(Object.keys(merged).every(key=>merged[key]===context[key]))return false;
      if(gesture?.doze)cancelGestures();
      const target=describeHintContext(merged);
      if(delivery&&merged.room!=='home'){finishDelivery();delivery=null;}
      const roomChanged=context.room!==merged.room,phaseChanged=context.phase!==merged.phase;
      const cue=gestureForContext(context,merged);
      if(roomChanged||phaseChanged)queuedGesture=null;
      // A greeting yields to composing; explicit save/reading feedback can finish.
      if(merged.typing&&queuedGesture?.id==='welcome-back')queuedGesture=null;
      if(introduction&&merged.room!=='welcome')leaveIntroduction();
      // The app's welcome can finish on its own deadline, even if rendering was paused.
      if(introduction?.shortFlight&&merged.room==='welcome'&&merged.introduction===false){
        const home=actorTarget;
        leaveIntroduction();introExit=null;
        actorFrom={...home};actorTarget=home;actorVelocity={x:0,y:0,width:0};actorAt=clock-actorDuration;
        poseTransition.duration=.22;
      }
      if(!roomChanged&&(!phaseChanged||cue)&&gesture&&!(merged.typing&&gesture.id==='welcome-back')){
        if(activity.id!==target.activity)activity={id:target.activity,start:clock};
      }else changeActivity(target.activity,target.activity==='thinking'?.9:target.activity==='listening'?.8:.6,roomChanged);
      context=merged;description=target;changePlacement(target.placement);
      if(context.room==='welcome')beginIntroduction();
      if(!['welcome','profile'].includes(context.room))letter='delivered';
      // Keep the first greeting, after stable navigation. Other feedback is
      // admitted now or dropped; it cannot replay after a higher-priority cue.
      if(cue==='welcome-back'&&!greeted&&!reduced&&visible&&!merged.typing){
        const delay=Math.max(.7,entry?1.2-clock:0);
        queuedGesture={id:cue,after:clock+delay,expires:clock+delay+.4,requestedAt:now()+delay*1000};
      }else if(cue&&cue!=='welcome-back')api.playGesture(cue);
      return true;
    },
    playGesture(id,{interrupt=false,doze=false,requestedAt=now()}={}){
      if(destroyed||delivery&&!delivery.done||!visible||placement==='away'||introduction||!gestures[id]||['offer-letter','deliver-letter'].includes(id)||manualPaused||description.frozen||reduced)return false;
      if(id==='stretch'&&!gesture?.doze)return false;
      if(doze&&(entry||teleport||poseTransition||introExit||nod))return false;
      // Explicit interrupt remains available to the library's isolated motion
      // review tools. App feedback uses the coordinated default.
      if(!interrupt&&!coordinator.accept(id,{active:gesture?.id||reaction?.id,requestedAt}))return false;
      const source=capturePose(true);
      const pawSource=options.pawGeometry&&(source.pose.pawWave>0||id==='welcome'||pawTransition)?captureDeliverySource():null;
      reaction=null;
      queuedGesture=null;gesture={id,start:clock,doze:id==='sleepy'&&doze};poseTransition={...source,at:clock,duration:.26};
      if(pawSource)pawTransition={paws:pawSource.paws,velocity:pawSource.pawVelocity,at:clock,duration:.38};
      return true;
    },
    react(){
      if(destroyed||delivery&&!delivery.done||!visible||gesture||reaction||manualPaused||description.frozen||reduced||entry||placement==='away'||introduction&&introAt(clock).time<WAVE_START)return false;
      queuedGesture=null;
      const id=nextWink;reaction={id,start:clock,duration:gestures[id].duration};nextWink=id==='wink-left'?'wink-right':'wink-left';return true;
    },
    /** One small nod with a glance to the left (-1) or right (1). False when she is busy. */
    acknowledge(direction=0){
      if(destroyed||nod||teleport||delivery&&!delivery.done||!visible||gesture||reaction||manualPaused||description.frozen||reduced||entry||placement==='away'||introduction||introExit)return false;
      nod={start:clock,direction:Math.sign(direction)||0};return true;
    },
    advance(seconds){
      if(destroyed||manualPaused||description.frozen||reduced||!visible||!Number.isFinite(seconds)||seconds<=0)return;
      if(dozing())return;
      const dt=Math.min(seconds,.1)*speed;clock+=dt;
      if(gesture?.doze)clock=Math.min(clock,gesture.start+DOZE_AT);
      if(delivery?.ready&&!delivery.done)delivery.time=Math.min(dailyDeliveryDuration,delivery.time+dt);
      if(introExit&&clock-introExit.at>=.9)introExit=null;
      if(introduction&&introAt(clock).time>=ENTRANCE_END){
        leaveIntroduction();introExit=null;actorFrom={...actorTarget};actorVelocity={x:0,y:0,width:0};actorAt=clock-actorDuration;
      }
      if(entry&&clock>=1.2)entry=false;
      if(teleport){teleport.elapsed+=Math.min(dt,TELEPORT_STEP);if(!teleporting())teleport=null;}
      if(poseTransition&&clock-poseTransition.at>=poseTransition.duration)poseTransition=null;
      if(pawTransition&&clock-pawTransition.at>=pawTransition.duration)pawTransition=null;
      if(reaction&&clock-reaction.start>=reaction.duration)reaction=null;
      if(nod&&clock-nod.start>=NOD)nod=null;
      if(gesture&&clock-gesture.start>=gestures[gesture.id].duration){
        const id=gesture.id;const source=capturePose();gesture=null;
        poseTransition={...source,at:clock,duration:.5};options.onComplete?.({gesture:id});
      }
      if(queuedGesture&&clock>=queuedGesture.expires)queuedGesture=null;
      if(queuedGesture&&clock>=queuedGesture.after){
        const cue=queuedGesture;queuedGesture=null;
        if(!entry&&!poseTransition&&api.playGesture(cue.id,{requestedAt:cue.requestedAt})&&cue.id==='welcome-back')greeted=true;
      }
      const follow=1-Math.exp(-dt*7);look.x+=(look.targetX-look.x)*follow;look.y+=(look.targetY-look.y)*follow;look.turn+=(look.targetTurn-look.turn)*follow;
    },
    setMotionPolicy(policy){
      if('visible'in policy){visible=Boolean(policy.visible);if(!visible)cancelGestures();}
      if('reduced'in policy){
        reduced=Boolean(policy.reduced);
        if(reduced&&delivery)finishDelivery();
        if(reduced){nod=null;teleport=null;introduction=null;introExit=null;gesture=null;reaction=null;poseTransition=null;pawTransition=null;queuedGesture=null;entry=false;actorFrom={...actorTarget};actorVelocity={x:0,y:0,width:0};actorAt=clock-actorDuration;look={x:0,y:0,targetX:0,targetY:0,turn:0,targetTurn:0};}
      }
    },
    setViewport(width,height){if(width>0&&height>0)aspect=width/height;},
    /** Where she looks, -1 to 1 on each axis. `turn` (0 to 1) also turns her head that way. */
    setPointer(x,y,turn=0){look.targetX=clamp(x,-1,1);look.targetY=clamp(y,-1,1);look.targetTurn=clamp(turn);},
    cancelGestures,
    setAccentsVisible(value){accentsVisible=Boolean(value);},
    pause(){manualPaused=true;},resume(){manualPaused=false;},
    setSpeed(value){if(Number.isFinite(value))speed=clamp(value,.25,1);},
    getState:snapshot,sample,destroy(){destroyed=true;}
  };
  if(context.room==='welcome')beginIntroduction();
  return api;
}
