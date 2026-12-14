// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { HintGuideProvider, HintGuideSlot, useHintGuideGesture } from './HintGuide';
import { HintOnboardingBackdrop, HintOnboardingWelcome } from './HintOnboarding';
import { getAnonId } from '../../lib/identity';
import { LanguageProvider } from '../../lib/i18n';
import { MotionPolicyProvider } from '../../lib/motionPolicy';
import { coverDecorations, useCoverDecorations } from '../../lib/decorationCover';

const native=vi.hoisted(()=>({listener:(_:boolean)=>{},remove:vi.fn()}));
vi.mock('../../lib/mobile/appLifecycle',()=>({addNativeAppStateListener:vi.fn(async(listener:(active:boolean)=>void)=>{native.listener=listener;return native.remove;})}));
// Keep the actual provider, scene player, director, coordinator, assets and policy.
// Only replace GPU drawing, which jsdom cannot provide.
vi.mock('../../../mascot-library/versions/v3.2/src/renderer.js',()=>({createRenderer:vi.fn(async()=>({render:vi.fn(),setCardBack:vi.fn(),destroy:vi.fn()}))}));
let now=1,media:EventTarget & {matches:boolean},raf:Map<number,FrameRequestCallback>,sequence=0;
beforeEach(()=>{
  now=1;raf=new Map();sequence=0;native.remove.mockClear();localStorage.clear();
  media=Object.assign(new EventTarget(),{matches:false});
  vi.stubGlobal('matchMedia',()=>media);
  vi.stubGlobal('requestAnimationFrame',(callback:FrameRequestCallback)=>{raf.set(++sequence,callback);return sequence;});
  vi.stubGlobal('cancelAnimationFrame',(id:number)=>raf.delete(id));
  vi.stubGlobal('ResizeObserver',class {observe(){} unobserve(){} disconnect(){}});
  vi.stubGlobal('IntersectionObserver',class {observe(){} disconnect(){}});
  vi.spyOn(performance,'now').mockImplementation(()=>now);
  vi.spyOn(document,'hidden','get').mockReturnValue(false);
  vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');
  vi.spyOn(HTMLElement.prototype,'getBoundingClientRect').mockReturnValue({x:10,y:10,left:10,top:10,right:210,bottom:210,width:200,height:200,toJSON(){}});
});
afterEach(()=>{cleanup();vi.restoreAllMocks();vi.unstubAllGlobals();});
function Buttons(){const play=useHintGuideGesture();return <><button onClick={()=>play('reassure')}>Failure</button><button onClick={()=>play('celebration')}>Saved</button></>;}
function Scene(){return <MotionPolicyProvider><HintGuideProvider enabled><HintGuideSlot context={{room:'settings',phase:'idle',hasMessages:false,keyboardOpen:false,typing:false,audioPlaying:false}}/><Buttons/></HintGuideProvider></MotionPolicyProvider>;}
function advance(ms:number){act(()=>{for(let t=0;t<ms;t+=16){now+=16;const pending=[...raf.values()];raf.clear();pending.forEach(fn=>fn(now));}});}

it.each(['first', 'return', 'replay'])('draws the flight sky only when needed on %s launch', async mode => {
  if (mode !== 'first') localStorage.setItem('hint_guide_welcome_seen_v32', '1');
  const noop = () => {};
  const context = {
    setTransform: noop, clearRect: noop, fillRect: noop, beginPath: noop,
    moveTo: noop, lineTo: noop, arc: noop, stroke: noop, fill: noop,
    createRadialGradient: () => ({ addColorStop: noop }),
  };
  const drawing = vi.spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(context as unknown as CanvasRenderingContext2D);
  const begin = vi.fn();
  const view = render(<LanguageProvider><MotionPolicyProvider><HintGuideProvider enabled>
    <HintOnboardingBackdrop />
    <HintOnboardingWelcome onContinue={begin} replayIntro={mode === 'replay'} />
  </HintGuideProvider></MotionPolicyProvider></LanguageProvider>);
  const welcome = view.getByTestId('hint-guide-welcome');
  const sky = view.container.querySelector<HTMLCanvasElement>('.hint-onboarding-guide-sky')!;
  const button = view.getByTestId('button-start-onboarding');
  if (mode === 'return') expect(button.closest('[inert]')).toBeNull();
  await waitFor(() => expect(welcome.dataset.phase).toBeDefined());
  if (mode === 'return') {
    expect(drawing).not.toHaveBeenCalled();
  } else {
    expect(Number(sky.style.opacity)).toBeGreaterThan(0);
    advance(2600);
    expect(sky.style.opacity).toBe('0');
  }
  expect(localStorage.getItem('hint_guide_welcome_seen_v32')).toBe('1');
  expect(button.closest('[inert]')).toBeNull();
  fireEvent.click(button);
  expect(begin).toHaveBeenCalledOnce();
});

it.each(['greeting','reduced motion'])('keeps hidden welcome actions out of focus until %s reveals them',async mode=>{
  localStorage.setItem('hint_anon_id',getAnonId());
  localStorage.setItem('hint_local_profile_index_v1',JSON.stringify([{id:'other',label:'Second profile',values:{}}]));
  const onContinue=vi.fn();
  const view=render(<LanguageProvider><MotionPolicyProvider><HintGuideProvider enabled>
    <HintOnboardingWelcome onContinue={onContinue}/>
  </HintGuideProvider></MotionPolicyProvider></LanguageProvider>);
  const welcome=view.getByTestId('hint-guide-welcome');
  await waitFor(()=>expect(welcome.dataset.phase).toBeDefined());
  const begin=view.getByTestId('button-start-onboarding'),profiles=welcome.querySelector('summary')!;
  expect(welcome.dataset.actions).toBe('waiting');
  expect(view.getAllByRole('button', {name:'Hint'})).toHaveLength(1);
  expect(view.getByTestId('hint-guide-layer').getAttribute('aria-hidden')).toBe('true');
  expect(view.getByRole('button',{name:'Skip intro'}).closest('[inert]')).toBeNull();
  expect(begin.closest('[inert]')).not.toBeNull();
  expect(profiles.closest('[inert]')).not.toBeNull();

  if(mode==='reduced motion')act(()=>{media.matches=true;media.dispatchEvent(new Event('change'));});
  else {
    advance(900);
    expect(welcome.dataset.phase).toBe('peek');
    expect(welcome.dataset.actions).toBe('waiting');
    advance(1700);
  }
  expect(welcome.dataset.actions).toBe('arrived');
  expect(begin.closest('[inert]')).toBeNull();
  expect(profiles.closest('[inert]')).toBeNull();
  fireEvent.click(begin);
  expect(onContinue).toHaveBeenCalledTimes(1);
});

it('covering surfaces hide the paused guide and restore the same player after the last surface closes',async()=>{
  function CoveringSurface(){useCoverDecorations();return <div role="dialog"/>;}
  const content=(covers:number)=><><Scene/>{covers>0&&<CoveringSurface key="receipt"/>}{covers>1&&<CoveringSurface key="second"/>}</>;
  const view=render(content(0)),layer=await view.findByTestId('hint-guide-layer');
  await waitFor(()=>expect(layer.dataset.gesture).toBeDefined());advance(1600);
  const canvas=layer.querySelector('canvas');
  expect(getComputedStyle(layer).visibility).toBe('visible');

  view.rerender(content(2));
  expect(getComputedStyle(layer).visibility).toBe('hidden');
  const clock=layer.dataset.clock;advance(5000);expect(layer.dataset.clock).toBe(clock);
  fireEvent.click(view.getByRole('button',{name:'Saved'}));
  view.rerender(content(1));
  expect(getComputedStyle(layer).visibility).toBe('hidden');
  advance(1000);expect(layer.dataset.clock).toBe(clock);

  view.rerender(content(0));
  expect(view.getByTestId('hint-guide-layer')).toBe(layer);
  expect(layer.querySelector('canvas')).toBe(canvas);
  expect(getComputedStyle(layer).visibility).toBe('visible');
  advance(1000);expect(layer.dataset.clock).not.toBe(clock);
  expect(layer.dataset.gesture).toBe('idle');
});

it.each(['browser','native','covered'] as const)('actual player drops ordinary feedback during %s suspension',async mode=>{
  const view=render(<Scene/>),layer=await view.findByTestId('hint-guide-layer');
  await waitFor(()=>expect(layer.dataset.gesture).toBeDefined());advance(1600);
  fireEvent.click(view.getByRole('button',{name:'Failure'}));advance(800);
  expect(layer.dataset.gesture).toBe('reassure');
  let release=()=>{};
  act(()=>{
    if(mode==='native')native.listener(false);
    if(mode==='covered')release=coverDecorations();
    if(mode==='browser'){
      vi.spyOn(document,'hidden','get').mockReturnValue(true);vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');
      document.dispatchEvent(new Event('visibilitychange'));
    }
  });
  const clock=layer.dataset.clock;advance(5000);expect(layer.dataset.clock).toBe(clock);
  fireEvent.click(view.getByRole('button',{name:'Saved'}));
  act(()=>{
    if(mode==='native')native.listener(true);
    if(mode==='covered')release();
    if(mode==='browser'){
      vi.spyOn(document,'hidden','get').mockReturnValue(false);vi.spyOn(document,'visibilityState','get').mockReturnValue('visible');
      document.dispatchEvent(new Event('visibilitychange'));
    }
  });
  advance(1000);expect(layer.dataset.gesture).toBe('idle');
  view.unmount();expect(raf.size).toBe(0);expect(native.remove).toHaveBeenCalledTimes(1);
});

it('system reduced motion switches mid-clip without replay and a later confirmed action still works',async()=>{
  const view=render(<Scene/>),layer=await view.findByTestId('hint-guide-layer');
  await waitFor(()=>expect(layer.dataset.gesture).toBeDefined());advance(1600);
  fireEvent.click(view.getByRole('button',{name:'Saved'}));advance(800);expect(layer.dataset.gesture).toBe('celebration');
  act(()=>{media.matches=true;media.dispatchEvent(new Event('change'));});
  const clock=layer.dataset.clock;advance(7000);expect(layer.dataset.clock).toBe(clock);expect(layer.dataset.gesture).toBe('idle');
  fireEvent.click(view.getByRole('button',{name:'Failure'}));
  act(()=>{media.matches=false;media.dispatchEvent(new Event('change'));});advance(1000);
  expect(layer.dataset.gesture).toBe('idle');
  fireEvent.click(view.getByRole('button',{name:'Saved'}));advance(300);expect(layer.dataset.gesture).toBe('celebration');
});

it('explains beta access on a new device without offering an empty profile list', () => {
  localStorage.setItem('hint_anon_id', getAnonId());
  const skip = vi.fn(), begin = vi.fn();
  const view = render(<LanguageProvider><HintOnboardingWelcome onContinue={begin} onSkip={skip} /></LanguageProvider>);
  expect(view.container.querySelector('summary')).toBeNull();
  expect(view.getByText(/tester code/)).toBeTruthy();
  fireEvent.click(view.getByRole('button', {name: 'Skip intro'}));
  expect(skip).toHaveBeenCalledOnce();
  expect(begin).not.toHaveBeenCalled();
});

it('remembers Skip intro across a restart from the tester form before the first greeting', async ({ onTestFinished }) => {
  const { default: App } = await import('../../App');
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  const previous = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollTo');
  Element.prototype.scrollTo = vi.fn();
  onTestFinished(() => {
    if (previous) Object.defineProperty(Element.prototype, 'scrollTo', previous);
    else Reflect.deleteProperty(Element.prototype, 'scrollTo');
    history.replaceState(null, '', '/');
  });
  history.replaceState(null, '', '/app');
  localStorage.setItem('hint_anon_id', getAnonId());
  const first = render(<App />);
  expect(first.getByTestId('button-start-onboarding').closest('[inert]')).not.toBeNull();
  fireEvent.click(first.getByRole('button', {name: 'Skip intro'}));
  await first.findByTestId('input-tester-code');
  advance(3100);
  first.unmount();
  const returning = render(<App />);
  expect(returning.getByTestId('button-start-onboarding').closest('[inert]')).toBeNull();
  expect(localStorage.getItem('hint_onboarding_complete_v3')).toBeNull();
});

it('still skips when the greeting cannot be saved', () => {
  const skip = vi.fn();
  const view = render(<LanguageProvider><HintOnboardingWelcome onContinue={vi.fn()} onSkip={skip} /></LanguageProvider>);
  vi.spyOn(Storage.prototype, 'setItem').mockImplementationOnce(() => { throw new DOMException(); });
  fireEvent.click(view.getByRole('button', {name: 'Skip intro'}));
  expect(skip).toHaveBeenCalledOnce();
});

it('holds one closed-eye doze without frames until a touch anywhere wakes her once', async () => {
  const view = render(<Scene />);
  const layer = await view.findByTestId('hint-guide-layer');
  await waitFor(() => expect(layer.dataset.gesture).toBeDefined());
  advance(5000);
  const z = view.getByText('z');
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    fireEvent.pointerDown(document.body);
    act(() => vi.advanceTimersByTime(59_999));
    expect(layer.dataset.gesture).toBe('idle');
    expect(z.hidden).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(layer.dataset.gesture).toBe('sleepy');
    advance(4000);
    expect(z.hidden).toBe(false);
    expect(raf.size).toBe(0);
    act(() => vi.advanceTimersByTime(180_000));
    expect(raf.size).toBe(0);
    fireEvent.pointerDown(document.body);
    expect(z.hidden).toBe(true);
    expect(layer.dataset.gesture).toBe('stretch');
    advance(800);
    fireEvent.pointerDown(document.body);
    advance(600);
    expect(layer.dataset.gesture).toBe('idle');
    expect(layer.dataset.reaction).toBe('none');
    view.unmount();
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});

it('reveals Begin inside three seconds even if the opening never draws a frame', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  try {
    const begin = vi.fn();
    const view = render(<LanguageProvider><MotionPolicyProvider><HintGuideProvider enabled>
      <HintOnboardingWelcome onContinue={begin} />
    </HintGuideProvider></MotionPolicyProvider></LanguageProvider>);
    const button = view.getByTestId('button-start-onboarding');
    expect(button.closest('[inert]')).not.toBeNull();
    act(() => vi.advanceTimersByTime(2550));
    expect(button.closest('[inert]')).toBeNull();
    fireEvent.click(button);
    expect(begin).toHaveBeenCalledOnce();
    view.unmount();
  } finally { vi.useRealTimers(); }
});
