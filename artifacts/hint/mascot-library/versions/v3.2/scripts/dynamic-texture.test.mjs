import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRenderer} from '../src/renderer.js';
import {sampleGesture} from '../src/motion.js';

const letterGeometry=JSON.parse(readFileSync(new URL('../assets/letter-geometry.json',import.meta.url),'utf8'));

function context2d(){
  return new Proxy({}, {get(_target,key){
    if(key==='createLinearGradient'||key==='createRadialGradient')return ()=>({addColorStop(){}});
    return ()=>{};
  }});
}

async function setup(t,webgl2=true){
  function stub(name,value){
    const original=Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,writable:true,value});
    t.after(()=>{if(original)Object.defineProperty(globalThis,name,original);else delete globalThis[name];});
  }
  class Context {
    uploads=[];mipmaps=0;
    texImage2D(...args){this.uploads.push(args.at(-1));}
    generateMipmap(){this.mipmaps++;}
    getShaderParameter(){return true;}
    getProgramParameter(){return true;}
    createTexture(){return {};}
    createBuffer(){return {};}
    createShader(){return {};}
    createProgram(){return {};}
  }
  const gl=new Proxy(new Context(),{get(target,key){
    if(key in target)return target[key];
    return /^[A-Z_0-9]+$/.test(key)?key:()=>{};
  }});
  stub('WebGL2RenderingContext',webgl2?Context:class {});
  stub('Image',class {set src(_value){this.onload();}});
  stub('document',{createElement(){return {getContext:()=>context2d()};}});
  const renderer=await createRenderer({width:1920,height:1920,getContext:()=>gl}, {
    images:{'expression-eyes':'eyes','expression-body':'body'},letterGeometry,
  });
  t.after(()=>renderer.destroy());
  gl.uploads.length=0;gl.mipmaps=0;
  const pose={...sampleGesture('wink-left',0),question:1,sparkles:1};
  const draw=(p=pose,look={x:0,y:0},time=0)=>renderer.render(p,time,look,'held','wink-left',0,{showEnvelope:false,paws:[]});
  return {gl,pose,draw};
}

test('identical face and accent frames upload and build mipmaps only once',async t=>{
  const {gl,pose,draw}=await setup(t);
  for(let frame=0;frame<6;frame++)draw({...pose},{x:0,y:0},frame/60);
  assert.equal(gl.uploads.length,2);
  assert.equal(gl.mipmaps,2);
  assert.deepEqual(gl.uploads.map(canvas=>[canvas.width,canvas.height]),[[448,240],[640,640]]);
  draw({...pose,head:.2,x:.1},{x:0,y:0},1);
  assert.equal(gl.uploads.length,2,'body movement does not change either picture');
});

test('only the changed face or accents upload again, including returning to an earlier picture',async t=>{
  const {gl,pose,draw}=await setup(t);
  draw();
  draw({...pose,speech:.4});
  assert.equal(gl.uploads.length,3);
  assert.equal(gl.uploads.at(-1).width,448);
  draw({...pose,speech:.4},{x:.2,y:0});
  assert.equal(gl.uploads.length,4);
  draw({...pose,speech:.4,question:.5},{x:.2,y:0});
  assert.equal(gl.uploads.length,5);
  assert.equal(gl.uploads.at(-1).width,640);
  draw({...pose,speech:.4,question:.5,sparkles:.2},{x:.2,y:0});
  assert.equal(gl.uploads.length,6);
  draw();
  assert.equal(gl.uploads.length,8);
  assert.equal(gl.mipmaps,8);
  draw();
  assert.equal(gl.uploads.length,8);
});

test('WebGL 1 skips repeated texture uploads without building mipmaps',async t=>{
  const {gl,draw}=await setup(t,false);
  draw();draw();draw();
  assert.equal(gl.uploads.length,2);
  assert.equal(gl.mipmaps,0);
});
