import test from 'node:test';
import assert from 'node:assert/strict';
import {canvasPixelRatio,MAX_PIXEL_RATIO} from '../src/pixel-ratio.js';

test('Hint is drawn at the phone\'s own pixel density, up to 3x',()=>{
  assert.equal(MAX_PIXEL_RATIO,3);
  assert.equal(canvasPixelRatio(3),3);
  assert.equal(canvasPixelRatio(2),2);
  assert.equal(canvasPixelRatio(2.625),2.625);
});

test('a denser screen than 3x does not make the canvas larger',()=>{
  assert.equal(canvasPixelRatio(4),3);
});

test('a missing or broken reading falls back to 1x',()=>{
  for(const value of [undefined,null,0,NaN,-2,Infinity,.5])assert.equal(canvasPixelRatio(value),1,String(value));
});
