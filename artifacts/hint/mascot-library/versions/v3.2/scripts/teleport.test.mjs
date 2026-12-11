import test from 'node:test';
import assert from 'node:assert/strict';
import {shouldTeleport,sampleTeleport,TELEPORT_OUT,TELEPORT_IN,TELEPORT_DURATION,TELEPORT_STEP} from '../src/teleport.js';
import {createHintSceneDirector} from '../src/scene-director.js';

const advance=(director,seconds)=>{for(let i=0;i<Math.ceil(seconds*120);i++)director.advance(seconds/Math.ceil(seconds*120));};
// A 440x956 phone: the dock perch (64 px) and the room corner (80 px).
const aspect=440/956,dock={x:.5,y:.927,width:64/440},corner={x:.87,y:.1,width:80/440};

test('Hint teleports only when her place really changes',()=>{
  assert.equal(shouldTeleport(dock,corner,aspect),true);
  assert.equal(shouldTeleport(corner,dock,aspect),true);
  // The same corner on the next page, a few pixels off: she stays and settles.
  assert.equal(shouldTeleport(corner,{...corner,x:corner.x-5/440,y:corner.y+4/956},aspect),false);
  // The same centre at a very different size (dock perch to the Ask stage) is a new place.
  assert.equal(shouldTeleport(dock,{...dock,width:192/440},aspect),true);
  assert.equal(shouldTeleport(dock,{...dock,width:70/440},aspect),false);
});

test('she sinks into a portal where she stood, then rises out of one at the new place',()=>{
  const start=sampleTeleport(dock,corner,0,aspect);
  assert.equal(start.phase,'out');
  assert.ok(Math.abs(start.actor.y-dock.y)<1e-9&&start.actor.x===dock.x&&start.actor.width===dock.width);
  assert.ok(start.portal.open<.05);

  const sinking=sampleTeleport(dock,corner,TELEPORT_OUT*.6,aspect);
  assert.equal(sinking.phase,'out');
  assert.equal(sinking.actor.x,dock.x);
  assert.ok(sinking.actor.y>dock.y,'moving down');
  assert.ok(sinking.portal.open>.9,'the portal is open while she passes through');
  // The rim sits at her feet and does not move while she passes through it.
  assert.ok(Math.abs(sinking.portal.y-(dock.y+dock.width*aspect*.39))<1e-9);
  assert.equal(sinking.portal.x,dock.x);

  const gone=sampleTeleport(dock,corner,TELEPORT_OUT-.001,aspect);
  assert.ok(gone.actor.y-gone.actor.width*aspect/2>=gone.portal.y-1e-9,'entirely below the rim before the portal closes');
  assert.ok(gone.portal.open<.2);

  const rising=sampleTeleport(dock,corner,TELEPORT_OUT+TELEPORT_IN*.45,aspect);
  assert.equal(rising.phase,'in');
  assert.equal(rising.actor.x,corner.x);assert.equal(rising.actor.width,corner.width);
  assert.ok(rising.actor.y>corner.y-.01,'still coming up');
  assert.ok(rising.portal.open>.9);
  assert.ok(Math.abs(rising.portal.y-(corner.y+corner.width*aspect*.39))<1e-9);

  const landed=sampleTeleport(dock,corner,TELEPORT_DURATION,aspect);
  assert.ok(Math.abs(landed.actor.y-corner.y)<1e-9);
  assert.equal(landed.portal.open,0);
  assert.equal(TELEPORT_DURATION,TELEPORT_OUT+TELEPORT_IN);
  assert.ok(TELEPORT_DURATION<=.65,'a page change must not feel slow');
});

test('the director teleports between far places, glides between near ones and snaps when motion is reduced',()=>{
  const director=createHintSceneDirector();director.setViewport(440,956);
  director.setAnchor(dock);advance(director,2);
  assert.equal(director.sample().portal,null);
  director.setAnchor(corner);
  const first=director.sample();
  assert.equal(first.portal.phase,'out');
  assert.ok(Math.abs(first.actor.x+first.actor.width/2-dock.x)<1e-6,'she has not moved sideways');
  assert.equal(director.getState().transitioning,true);
  advance(director,TELEPORT_OUT+.02);
  const arriving=director.sample();
  assert.equal(arriving.portal.phase,'in');
  assert.ok(Math.abs(arriving.actor.x+arriving.actor.width/2-corner.x)<1e-6,'she is already at the new place');
  assert.equal(arriving.shadow.opacity,0);
  advance(director,TELEPORT_IN+.05);
  const settled=director.sample();
  assert.equal(settled.portal,null);
  assert.ok(Math.abs(settled.actor.x+settled.actor.width/2-corner.x)<1e-9);
  assert.ok(Math.abs(settled.actor.y+settled.actor.height/2-corner.y)<1e-9);
  assert.equal(director.getState().transitioning,false);

  // A few pixels: no portal, the old glide.
  director.setAnchor({...corner,x:corner.x-5/440});
  assert.equal(director.sample().portal,null);
  advance(director,1);

  // A new destination in the middle of a teleport: she comes out at the newest one.
  director.setAnchor(dock);advance(director,TELEPORT_OUT*.5);
  const elsewhere={x:.2,y:.3,width:.2};director.setAnchor(elsewhere);
  advance(director,TELEPORT_DURATION+.05);
  assert.ok(Math.abs(director.sample().actor.x+director.sample().actor.width/2-elsewhere.x)<1e-9);
  assert.equal(director.sample().portal,null);

  director.setMotionPolicy({reduced:true});director.setAnchor(dock);
  assert.equal(director.sample().portal,null);
  assert.equal(director.getState().transitioning,false);
  assert.ok(Math.abs(director.sample().actor.x+director.sample().actor.width/2-dock.x)<1e-9);
});

test('scrolling during a teleport carries both portals with the page',()=>{
  const director=createHintSceneDirector();director.setViewport(440,956);
  director.setAnchor(dock);advance(director,2);
  director.setAnchor(corner);advance(director,TELEPORT_OUT+TELEPORT_IN*.5);
  const before=director.sample();
  director.setAnchor({...corner,y:corner.y-.05},{followLayout:true});
  const after=director.sample();
  assert.ok(Math.abs(after.portal.y-before.portal.y+.05)<1e-9);
  assert.ok(Math.abs(after.actor.y-before.actor.y+.05)<1e-9);
});

test('with no place on a page she leaves through a portal, and returns through one',()=>{
  const director=createHintSceneDirector({context:{room:'history',phase:'idle'}});director.setViewport(440,956);
  director.setAnchor(corner);advance(director,2);
  director.setContext({room:'away',phase:'idle'});
  const leaving=director.sample();
  assert.equal(leaving.portal.phase,'out');
  assert.ok(Math.abs(leaving.actor.x+leaving.actor.width/2-corner.x)<1e-6,'she does not fly off the side');
  advance(director,TELEPORT_OUT+.05);
  assert.equal(director.sample().portal,null);
  assert.equal(director.getState().placement,'away');
  advance(director,1);assert.equal(director.getState().transitioning,false);
  assert.ok(director.sample().actor.x>=1,'out of sight');
  director.setContext({room:'history',phase:'idle'});director.setAnchor(dock);
  const returning=director.sample();
  assert.equal(returning.portal.phase,'in');
  assert.ok(Math.abs(returning.actor.x+returning.actor.width/2-dock.x)<1e-6,'she comes up where she belongs');
  advance(director,TELEPORT_IN+.05);
  assert.equal(director.sample().portal,null);
  assert.ok(Math.abs(director.sample().actor.y+director.sample().actor.height/2-dock.y)<1e-9);
});

test('a stalled screen cannot swallow the teleport: every drawn frame shows a small step',()=>{
  const director=createHintSceneDirector();director.setViewport(440,956);
  director.setAnchor(dock);advance(director,2);
  director.setAnchor(corner);
  // The page change blocks the screen: three frames arrive a tenth of a second apart.
  let drawn=0;
  for(let i=0;i<3;i++){director.advance(.1);if(director.sample().portal)drawn++;}
  assert.equal(drawn,3);
  assert.equal(director.sample().portal.phase,'out','still on her way in after three stalled frames');
  let frames=3;while(director.sample().portal&&frames<200){director.advance(1/60);frames++;}
  assert.ok(frames>=Math.floor(TELEPORT_DURATION/TELEPORT_STEP),'the whole passage was drawn');
  assert.ok(Math.abs(director.sample().actor.x+director.sample().actor.width/2-corner.x)<1e-9);
});

test('a large Hint narrows into a smaller portal instead of opening a hole a third of the screen wide',()=>{
  const stage={x:.5,y:.235,width:240/440};
  const standing=sampleTeleport(stage,dock,0,aspect),through=sampleTeleport(stage,dock,TELEPORT_OUT-.001,aspect);
  assert.equal(standing.actor.width,stage.width);
  assert.ok(Math.abs(standing.actor.y-stage.y)<1e-9);
  assert.ok(standing.portal.width<stage.width*.6,'the rim is well inside her width');
  assert.ok(through.actor.width<stage.width*.8,'she has narrowed');
  assert.ok(through.actor.width<=through.portal.width/.78+1e-9,'to the width the rim allows');
  assert.ok(through.actor.y-through.actor.width*aspect/2>=through.portal.y-1e-9,'and is entirely under it');
  // The small places are unchanged: no narrowing in the dock or the corner.
  assert.equal(sampleTeleport(dock,corner,TELEPORT_OUT*.9,aspect).actor.width,dock.width);
  const up=sampleTeleport(dock,stage,TELEPORT_DURATION,aspect);
  assert.ok(Math.abs(up.actor.width-stage.width)<1e-9&&Math.abs(up.actor.y-stage.y)<1e-9,'she arrives at full size');
});
