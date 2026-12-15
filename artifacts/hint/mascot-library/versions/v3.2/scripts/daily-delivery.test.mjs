import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {sampleDailyDelivery,dailyDeliveryDuration} from '../src/daily-delivery-motion.js';
import {createHintSceneDirector} from '../src/scene-director.js';
import {neutralPose} from '../src/motion.js';
const geometry=JSON.parse(await readFile(new URL('../assets/letter-geometry.json',import.meta.url),'utf8'));
const advance=(d,seconds)=>{const n=Math.ceil(seconds*120);for(let i=0;i<n;i++)d.advance(seconds/n);};
const sizes=[[375,667,142,228],[440,956,202,325],[1024,768,162,261]];
function setup([w,h,cw,ch]){
  const aspect=w/h,card={x:(1-cw/w)/2,y:74/h,width:cw/w,height:ch/h};
  const home={x:.5-36/w,y:0,width:72/w,height:72/h};
  const source={actor:home,pose:neutralPose(),look:{x:0,y:0}};
  return {aspect,card,home,source,geometry};
}
test('sealed paper descends on an arc clear of the face, with no forward zoom',()=>{
  for(const size of sizes){
    const args=setup(size),{card,home}=args;
    const sample=time=>sampleDailyDelivery({...args,time,clock:10+time});
    let previous=-Infinity,previousHandoff=0;
    for(let i=0;i<=270;i++){
      const {actor,pose,letterScene:s,letter}=sample(i/200);
      assert.ok(Object.values(pose).every(Number.isFinite));
      assert.equal(letter,'delivered','empty paws');
      assert.equal(actor.width,home.width);
      assert.equal(s.opening,0);
      const [left,top]=s.point(0,0),[right,bottom]=s.point(1,1);
      assert.ok(Math.abs(right-left-card.width*.57)<1e-9);
      assert.ok(Math.abs(bottom-top-card.width*.57*args.aspect*.66)<1e-9);
      assert.ok(top>=previous);previous=top;
      if(s.opacity>0)assert.ok(right<actor.x||top>actor.y+actor.height*.65,'clear of Hint at '+i/200);
      assert.equal(s.envelopeOpacity+s.handoff,1);
      assert.ok(s.handoff>=previousHandoff);previousHandoff=s.handoff;
      if(s.handoff>0){
        assert.deepEqual(actor,home,'back in the header before the card appears');
        assert.ok(Math.abs((left+right)/2-card.x-card.width/2)<1e-9);
        assert.ok(Math.abs((top+bottom)/2-card.y-card.height/2)<1e-9);
      }
    }
    const start=sample(.34).letterScene.point(.5,.5),middle=sample(.55).letterScene.point(.5,.5);
    assert.ok(start[1]<card.y&&middle[0]<start[0]);
    const final=sample(dailyDeliveryDuration);
    assert.deepEqual(final.actor,home);
    assert.equal(final.phase,'ready');assert.equal(final.letterScene.handoff,1);
    assert.ok(dailyDeliveryDuration+.86>=2&&dailyDeliveryDuration+.86<=2.5);
  }
});
test('Hint watches the descent, blinks and nods at landing, then returns to idle',()=>{
  const sample=time=>sampleDailyDelivery({...setup(sizes[0]),time,clock:10+time});
  assert.ok(sample(.36).look.y<-.5&&sample(.36).look.x<0);
  assert.ok(sample(.72).look.y>.5);
  const {pose}=sample(.99);
  assert.equal(pose.eyeLeft,1);assert.equal(pose.eyeRight,1);assert.ok(pose.headPitch>.3);
  const last=sample(dailyDeliveryDuration);
  assert.equal(last.pose.eyeLeft,0);assert.equal(last.pose.headPitch,0);
  assert.equal(last.pose.pawHug,0);assert.ok(Math.abs(last.look.y)<1e-9);
});
test('delivery waits for its artwork, pauses when hidden, and ends once without changing identity',()=>{
  const d=createHintSceneDirector({context:{room:'home',phase:'waiting'},letterGeometry:geometry});
  d.setViewport(375,667);advance(d,2);
  const value={key:'2026-10-20:moon',card:setup(sizes[0]).card,ready:false};
  d.setDelivery(value);advance(d,2);assert.equal(d.sample().delivery.time,0);
  const before=d.sample();d.setDelivery({...value,ready:true});assert.deepEqual(d.sample().actor,before.actor);
  advance(d,.62);
  const handingOff=d.sample();
  assert.equal(d.playGesture('celebration',{interrupt:true}),false,'explicit feedback cannot interrupt paper handoff');
  assert.deepEqual(d.sample().delivery,handingOff.delivery);
  d.setMotionPolicy({visible:false});const paused=d.sample();advance(d,20);
  assert.deepEqual(d.sample().actor,paused.actor);assert.deepEqual(d.sample().delivery,paused.delivery);
  d.setMotionPolicy({visible:true});advance(d,dailyDeliveryDuration-.62+.01);assert.equal(d.sample().delivery.phase,'ready');
  d.setDelivery({...value,ready:true,done:true});d.setDelivery({...value,ready:true});advance(d,3);
  assert.equal(d.sample().delivery.phase,'ready');assert.equal(d.sample().delivery.key,value.key);
  assert.equal(d.sample().letterScene,undefined);
});
test('starting delivery preserves the moving companion position and incoming velocity',()=>{
  const d=createHintSceneDirector({context:{room:'home'},letterGeometry:geometry});d.setViewport(375,667);
  advance(d,2);d.setAnchor({x:.5,y:.05,width:72/375});advance(d,.3);
  const before=d.sample();d.advance(.0001);const source=d.sample();
  d.setDelivery({key:'today',card:setup(sizes[0]).card,ready:true});
  assert.deepEqual(d.sample().actor,source.actor);d.advance(.0001);const after=d.sample();
  for(const key of ['x','y','width','height'])assert.ok(Math.abs((source.actor[key]-before.actor[key])/.0001-(after.actor[key]-source.actor[key])/.0001)<.008,key);
});
test('skip, reduced motion, navigation and new receipts cannot replay an obsolete letter',()=>{
  for(const action of ['skip','reduce','navigate']){
    const d=createHintSceneDirector({context:{room:'home'},letterGeometry:geometry});advance(d,2);
    const value={key:'today',card:setup(sizes[0]).card,ready:true};d.setDelivery(value);advance(d,.77);
    const frame=d.sample();
    if(action==='skip')d.setDelivery({...value,done:true});
    if(action==='reduce')d.setMotionPolicy({reduced:true});
    if(action==='navigate')d.setContext({room:'ask',phase:'thinking'});
    assert.equal(d.sample().letterScene,undefined);
    if(action==='skip'){
      // Returning from centre to corner coordinates costs a rounding step.
      const after=d.sample().actor;
      for(const key of Object.keys(after))assert.ok(Math.abs(after[key]-frame.actor[key])<1e-14,key);
    }
    if(action==='navigate')assert.equal(d.sample().delivery,null);
    d.setMotionPolicy({reduced:false});advance(d,10);assert.equal(d.sample().letter,'delivered');
    d.setDelivery(null);d.setContext({room:'home'});d.setDelivery({...value,key:'tomorrow'});
    assert.equal(d.sample().delivery.time,0);assert.equal(d.sample().delivery.key,'tomorrow');
  }
});
