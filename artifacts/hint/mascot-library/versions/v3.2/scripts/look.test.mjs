import test from 'node:test';
import assert from 'node:assert/strict';
import {touchLook} from '../src/look.js';
import {createHintSceneDirector} from '../src/scene-director.js';

const advance=(director,seconds)=>{for(let i=0;i<Math.ceil(seconds*120);i++)director.advance(seconds/Math.ceil(seconds*120));};
// Hint in the room corner of a 440x956 phone: an 80 px box.
const hint={left:340,top:60,width:80,height:80},screen={height:956};

test('her eyes turn toward a finger that touches near her',()=>{
  const right=touchLook(hint,{x:440,y:100},screen),below=touchLook(hint,{x:380,y:300},screen),left=touchLook(hint,{x:200,y:100},screen);
  assert.ok(right.x>.4&&Math.abs(right.y)<.01);
  assert.ok(below.y>.9&&Math.abs(below.x)<.01);
  assert.ok(left.x<-.9);
  // On her own face she looks straight at the person.
  assert.deepEqual(touchLook(hint,{x:380,y:100},screen),{x:0,y:0});
  // Never past the edge of her eyes, however far the finger is within reach.
  const corner=touchLook(hint,{x:0,y:500},screen);
  assert.ok(corner.x>=-1&&corner.x<=1&&corner.y>=-1&&corner.y<=1);
});

test('a touch far down the screen is not about her',()=>{
  assert.equal(touchLook(hint,{x:380,y:900},screen),null);
  assert.equal(touchLook({...hint,width:0},{x:380,y:100},screen),null);
});

test('a tab change she stays in place for gets one small nod toward it, and nothing while she is busy',()=>{
  const director=createHintSceneDirector({context:{room:'home',phase:'idle'}});director.setViewport(440,956);
  director.setAnchor({x:.5,y:.927,width:64/440});advance(director,2);
  const rest=director.sample().pose;
  assert.equal(director.acknowledge(1),true);
  assert.equal(director.acknowledge(1),false,'not twice at once');
  advance(director,.16);
  const mid=director.sample();
  assert.ok(mid.pose.headPitch>rest.headPitch+.05,'a small dip of the head');
  assert.ok(mid.look.x>.2,'a glance toward the tab');
  assert.equal(mid.portal,null);
  advance(director,.3);
  const after=director.sample();
  assert.ok(Math.abs(after.pose.headPitch-rest.headPitch)<.03,'her head is back up');
  assert.ok(Math.abs(after.look.x)<.05,'and back');
  assert.equal(director.acknowledge(-1),true);advance(director,.16);
  assert.ok(director.sample().look.x<-.2);
  advance(director,1);
  // Not during a teleport, and not when motion is reduced.
  director.setAnchor({x:.87,y:.1,width:80/440});
  assert.equal(director.acknowledge(1),false);
  advance(director,1.5);
  director.setMotionPolicy({reduced:true});
  assert.equal(director.acknowledge(1),false);
});

test('a touch turns her head toward the finger and lets it return; a mouse moves only her eyes',()=>{
  const director=createHintSceneDirector({context:{room:'home',phase:'idle'}});director.setViewport(440,956);
  director.setAnchor({x:.5,y:.25,width:.5});advance(director,2);
  const rest=director.sample();
  director.setPointer(1,0,1);advance(director,1);
  const toward=director.sample();
  assert.ok(toward.pose.headYaw>rest.pose.headYaw+.08,'head turned');
  assert.ok(toward.look.x>rest.look.x+.1,'eyes too');
  director.setPointer(0,0);advance(director,1.2);
  assert.ok(Math.abs(director.sample().pose.headYaw-rest.pose.headYaw)<.02,'and back');
  director.setPointer(1,0);advance(director,1);
  assert.ok(Math.abs(director.sample().pose.headYaw-rest.pose.headYaw)<.02,'the mouse does not turn her head');
  assert.ok(director.sample().look.x>rest.look.x+.1);
});
