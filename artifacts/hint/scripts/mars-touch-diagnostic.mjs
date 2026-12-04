import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Bounded receiver observations; the production wheel and its regression test stay unchanged.
const localSmoke = process.argv.includes('--local-smoke');
if (process.platform !== 'linux' && !localSmoke) throw new Error('Linux is required; --local-smoke is explicitly non-Linux evidence');
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const app = path.join(root, 'artifacts/hint');
const diagnosticScriptSha256 = createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex');
const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
const baseline = '76a1111e149179b35fd1f3544cb34224b25edb7c';
const expected = {
  'artifacts/hint/src': '4127782d1848e6ae00b01895c30e4e98f7ea5b1a',
  'artifacts/hint/public': '3c5f70ece32eecda209ef217618db031dd9ec66f',
  'artifacts/hint/vite.config.ts': 'ea1875247e2576e788d21f7e281ef0f1d73e4c19',
  'artifacts/hint/package.json': '8e366854bd7446165bdb1517db595ba8a147e72f',
  'pnpm-lock.yaml': 'a1f5ff2892b5fc17bde3d487c81b3d4168c3958b',
};
for (const [file, oid] of Object.entries(expected)) {
  if (execFileSync('git', ['rev-parse', `HEAD:${file}`], { cwd: root, encoding: 'utf8' }).trim() !== oid) throw new Error(`Runtime input differs: ${file}`);
}
if (!localSmoke && execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }).trim()) throw new Error('A clean hosted checkout is required');
if (!process.env.HINT_MARS_OUTPUT || !process.env.HINT_MARS_BUILD) throw new Error('Explicit output and verified build directories are required');
const out = path.resolve(process.env.HINT_MARS_OUTPUT), build = path.resolve(process.env.HINT_MARS_BUILD);
if ((await readFile(path.join(build, 'verified-source.txt'), 'utf8')).trim() !== baseline) throw new Error('Wrong tested build revision');
await mkdir(out, { recursive: false });
const generated = path.join(out, 'generated'); await mkdir(generated);
const sourceFile = path.join(app, 'e2e/astrology-wheel-touch.spec.ts');
const source = (await readFile(sourceFile, 'utf8')).replaceAll('\r\n', '\n');
const sourceHash = createHash('sha256').update(source).digest('hex');
if (sourceHash !== 'aa4ad4af44221f216fffccccdd22902791b57f3d236c441b5d239d0285c15cdd') throw new Error('The original wheel test changed');
let spec = source.split('for (const reduced of [false, true])')[0];
const replaceOnce = (from, to) => {
  if (spec.split(from).length !== 2) throw new Error('Diagnostic instrumentation anchor changed');
  spec = spec.replace(from, to);
};
// These windows observe natural progress; no animation control APIs are used.
const phases = [
  { name: 'early', min: 0.1, max: 0.3 },
  { name: 'middle', min: 0.4, max: 0.6 },
  { name: 'late', min: 0.7, max: 0.9 },
  { name: 'settled-control', min: 1, max: 1 },
];
const animationState = `(svg: Element) => {
  const entrance = svg.closest('.astro-page-enter');
  const animations = (entrance?.getAnimations() ?? []).map(a => ({
    name: (a as CSSAnimation).animationName ?? null, currentTime: a.currentTime,
    startTime: a.startTime, playbackRate: a.playbackRate, playState: a.playState,
    timing: a.effect?.getComputedTiming(),
  }));
  const candidates = animations.filter(a => a.name === 'astro-page-appear' &&
    Number.isFinite(a.timing?.endTime) && Number.isFinite(a.timing?.activeDuration) && Number(a.timing?.activeDuration) > 0);
  const active = candidates.length === 1 ? candidates[0] : null;
  return { time: performance.now(), transform: entrance ? getComputedStyle(entrance).transform : null,
    phase: active?.timing?.progress ?? null, entrance: active, animations };
}`;
const inWindow = `(state: ReturnType<typeof stateOf>, requested: {name:string,min:number,max:number}) =>
  state.phase !== null && state.phase >= requested.min && state.phase <= requested.max &&
  (requested.name === 'settled-control' ? state.entrance?.playState === 'finished' :
    state.entrance?.playState === 'running' && state.entrance.playbackRate === 1)`;
replaceOnce('function measure(wheel: Locator) {', 'function measure(wheel: Locator, requested: {name:string,min:number,max:number}) {');
replaceOnce('return wheel.evaluate(svg => {', `return wheel.evaluate(async (svg, requested) => {
    const stateOf = ${animationState};
    const inWindow = ${inWindow};
    const waitStarted = performance.now(), waitLimitMs = 5000;
    const phaseObservations: ReturnType<typeof stateOf>[] = [];
    // Synchronize in this evaluation so no protocol round trip intervenes before center capture.
    const phaseWait = await new Promise<{captured:boolean,reason:string}>(resolve => {
      let frame = 0, done = false;
      const finish = (captured:boolean,reason:string) => {
        if(done)return; done=true; cancelAnimationFrame(frame); clearTimeout(deadline);
        resolve({captured,reason});
      };
      const deadline = setTimeout(()=>finish(false,'phase-wait-expired'),waitLimitMs);
      const poll = () => {
        const current = stateOf(svg); phaseObservations.push(current);
        if(performance.now()-waitStarted >= waitLimitMs) return finish(false,'phase-wait-expired');
        if(inWindow(current,requested)) return finish(true,'requested-phase-observed');
        if(current.phase !== null && current.phase > requested.max) return finish(false,'requested-phase-already-passed');
        frame=requestAnimationFrame(poll);
      };
      poll();
    });
    const wait = { ...phaseWait, requested, waitStarted, waitFinished:performance.now(), waitLimitMs, phaseObservations };
    const axial: any[] = [], hitTests: any[] = [], centerCaptures: any[] = [];
    const diagnostic = { wait, measuredAt:performance.now(), axial, hitTests, centerCaptures };
    if(!phaseWait.captured)return {diagnostic,strays:[],buttons:[]};
    let lastHit: any = null;
    const describe = (el: Element | null) => el ? { tag: el.tagName, class: el.getAttribute('class'), body: el.closest('[data-body]')?.getAttribute('data-body') ?? null, label: el.closest('[role="button"]')?.getAttribute('aria-label') ?? null } : null;
    const geometry = (el: Element) => {
      const circle=el.querySelector('.astro-wheel-hit') as SVGCircleElement | null;
      const matrix=circle?.getScreenCTM();
      return {box:el.getBoundingClientRect().toJSON(),circleBox:circle?.getBoundingClientRect().toJSON(),
        ctm:matrix ? {a:matrix.a,b:matrix.b,c:matrix.c,d:matrix.d,e:matrix.e,f:matrix.f} : null,
        radius:circle?.r.baseVal.value,
        ancestors:[el,el.parentElement,svg,svg.closest('.astro-page-enter')].filter(Boolean).map(node=>({tag:node!.tagName,class:node!.getAttribute('class'),transform:getComputedStyle(node!).transform}))};
    };`);
replaceOnce('      const box = el.getBoundingClientRect();', `      const captureStarted = performance.now(), captureState = stateOf(svg);
      const box = el.getBoundingClientRect();`);
replaceOnce('      return { el, body, name:', `      centerCaptures.push({body,started:captureStarted,finished:performance.now(),state:captureState,box:box.toJSON(),center:{x:box.x+box.width/2,y:box.y+box.height/2},geometry:body==='mars'?geometry(el):null});
      return { el, body, name:`);
replaceOnce('const receiver = (x: number, y: number) => {', `const receiver = (x: number, y: number, role='original') => {`);
replaceOnce('      const top = document.elementFromPoint(x, y);', `      const started=performance.now(), state=stateOf(svg);
      const top = document.elementFromPoint(x, y);
      lastHit={role,x,y,started,hitAt:performance.now(),state,actualReceiver:describe(top)};
      hitTests.push(lastHit);`);
replaceOnce('const got = receiver(button.x + dx * d, button.y + dy * d);', `const got = receiver(button.x + dx * d, button.y + dy * d);
        if (button.body === 'mars') {
          const originalHit=lastHit, started=performance.now();
          const currentGeometry=geometry(button.el), box=currentGeometry.box;
          const currentCenter={x:box.x+box.width/2,y:box.y+box.height/2};
          let comparison=null;
          if(got.body!=='mars') {
            const x=currentCenter.x+dx*d,y=currentCenter.y+dy*d;
            const result=receiver(x,y,'current-center-comparison');
            comparison={center:currentCenter,geometry:currentGeometry,x,y,result,hit:lastHit};
          }
          axial.push({distance:d,dx,dy,x:button.x+dx*d,y:button.y+dy*d,
            capturedCenter:{x:button.x,y:button.y},originalSize:{width:button.width,height:button.height},
            originalReceiver:got,originalHit,currentGeometry,currentCenter,comparison,
            receiverStackAfterOriginalHit:document.elementsFromPoint(button.x+dx*d,button.y+dy*d).slice(0,5).map(describe),
            stateAfter:stateOf(svg),
            neighbours:buttons.filter(other=>other!==button).map(other=>{
              const box=other.el.getBoundingClientRect();return {body:other.body,capturedCenter:{x:other.x,y:other.y},currentBox:box.toJSON(),distance:Math.hypot(other.x-button.x,other.y-button.y)};
            }).sort((a,b)=>a.distance-b.distance).slice(0,3),
            captureCostMs:performance.now()-started});
        }`);
replaceOnce('      strays,\n      buttons:', '      diagnostic,\n      strays,\n      buttons:');
replaceOnce('  });\n}\n\n/** Check the existing axial thresholds;', '  }, requested);\n}\n\n/** Check the existing axial thresholds;');
replaceOnce('async function expectTouchReach(wheel: Locator, info: TestInfo, label: string) {', 'async function expectTouchReach(wheel: Locator, info: TestInfo, label: string, observation: Awaited<ReturnType<typeof measure>>) {');
replaceOnce('const { buttons, strays } = await measure(wheel);', 'const { buttons, strays } = observation;');
spec = spec.replace('from "./fixtures"', `from ${JSON.stringify(path.join(app, 'e2e/fixtures').replaceAll('\\', '/'))}`);
spec += `
for (const requested of ${JSON.stringify(phases)}) {
 test('Mars receiver '+requested.name, async ({page}, info) => {
  const wheel = await openChart(page, 'spread', {theme:'bright',reduced:false});
  const observed = await measure(wheel,requested);
  const stateOf = ${animationState};
  const inWindow = ${inWindow};
  const marsCapture=observed.diagnostic.centerCaptures.find((c:any)=>c.body==='mars');
  const axial=observed.diagnostic.axial;
  const coverage={requested,wait:observed.diagnostic.wait.captured,
    center:!!marsCapture&&inWindow(marsCapture.state,requested),
    axialHitCount:axial.length,
    axialHitsInWindow:axial.filter((p:any)=>inWindow(p.originalHit.state,requested)).length};
  const complete=coverage.wait&&coverage.center&&coverage.axialHitCount>0&&coverage.axialHitsInWindow===coverage.axialHitCount;
  const misses=axial.filter((p:any)=>p.originalReceiver.body!=='mars');
  const outcome=!complete?'uncaptured-phase':misses.length?'captured-with-original-miss':'captured-without-original-miss';
  await info.attach('mars-receiver-observations',{contentType:'application/json',body:JSON.stringify({mode:requested.name,outcome,coverage,observation:observed,instrumentation:'Original opening and measurement order retained. A bounded natural-phase wait is inserted immediately before center capture in the same evaluation. Every original hit records timing/phase; each missed Mars axial sample retains a separate synchronous current-center receiver. Reads and rAF synchronization perturb timing. No pause, seek, slowdown, reopening or synthetic failure.'})});
  const miss=misses[0];
  if(miss){
    await page.evaluate(()=>{
      (window as any).__marsTapEvents=[];
      for(const type of ['pointerdown','pointerup','touchstart','click'])document.addEventListener(type,event=>{
        const e=event as PointerEvent;const target=event.target as Element;
        const touch=(event as TouchEvent).changedTouches?.[0];
        (window as any).__marsTapEvents.push({time:performance.now(),type,isTrusted:event.isTrusted,x:touch?.clientX??e.clientX,y:touch?.clientY??e.clientY,tag:target.tagName,class:target.getAttribute('class'),body:target.closest('[data-body]')?.getAttribute('data-body'),label:target.closest('[role="button"]')?.getAttribute('aria-label')});
      },{capture:true});
    });
    const beforeTap=await wheel.evaluate((svg,{x,y})=>{
      const stateOf=${animationState};
      const state=stateOf(svg),target=document.elementFromPoint(x,y);
      return {time:performance.now(),state,receiver:{tag:target?.tagName,class:target?.getAttribute('class'),body:target?.closest('[data-body]')?.getAttribute('data-body')}};
    },{x:miss.x,y:miss.y});
    let error:string|null=null;
    try{await page.touchscreen.tap(miss.x,miss.y);}catch(e){error=String(e);}
    const events=await page.evaluate(()=>(window as any).__marsTapEvents);
    await info.attach('mars-trusted-tap',{contentType:'application/json',body:JSON.stringify({performed:true,coordinate:{x:miss.x,y:miss.y},originalHit:miss.originalHit,beforeTap,events,error,note:'First original missed coordinate only. Browser-evaluation and protocol boundaries permit motion before the trusted tap. beforeTap is the last observed phase, not an atomic tap-time phase. No event cancellation or synthetic dispatch.'})});
    if(error)throw new Error(error);
  }else await info.attach('mars-trusted-tap',{contentType:'application/json',body:JSON.stringify({performed:false,reason:observed.diagnostic.wait.captured?'No original Mars axial sample missed; tap path unexercised':'Phase uncaptured; measurement and tap paths unexercised'})});
  test.skip(!observed.diagnostic.wait.captured,'uncaptured-phase: '+observed.diagnostic.wait.reason);
  // Always assert the retained original observations before coverage; comparison cannot erase a miss.
  const {buttons}=await expectTouchReach(wheel,info,'spread',observed);
  const roomy=buttons.filter(button=>button.nearest>=45);
  expect(roomy.length).toBeGreaterThan(0);
  for(const button of roomy)expect(Math.min(button.horizontalAxisOwnedSpanPx,button.verticalAxisOwnedSpanPx),button.name+' owned span on both axes').toBeGreaterThanOrEqual(44);
  expect(complete,'uncaptured-phase: capture and every original Mars axial hit must be in the requested window').toBe(true);
 });
}
`;
await writeFile(path.join(generated, 'receiver.spec.ts'), spec);
const port = '5188';
const config = `const path=require('node:path'); const app=${JSON.stringify(app)};
const original=require(path.join(app,'playwright.production.config.ts')).default;
module.exports={...original,testDir:__dirname,testMatch:'receiver.spec.ts',outputDir:${JSON.stringify(path.join(out, 'artifacts'))},workers:1,retries:0,repeatEach:1,maxFailures:0,projects:[original.projects.find(p=>p.name==='iphone-se')],
reporter:[['list'],['json',{outputFile:${JSON.stringify(path.join(out, 'results.json'))}}]],use:{...original.use,baseURL:'http://127.0.0.1:${port}',trace:'on'},
webServer:{...original.webServer,url:'http://127.0.0.1:${port}',cwd:app,command:${JSON.stringify(`"${process.execPath}" "${path.join(app, 'node_modules/vite/bin/vite.js')}" preview --host 127.0.0.1 --strictPort --outDir "${path.join(build, 'public')}"`)},env:{...process.env,PORT:'${port}',API_PROXY_TARGET:'http://127.0.0.1:1'}}};`;
await writeFile(path.join(generated, 'config.cjs'), config);
const args = [path.join(app, 'node_modules/@playwright/test/cli.js'), 'test', '--config', path.join(generated, 'config.cjs')];
const started = new Date().toISOString();
const child = spawn(process.execPath, args, {cwd:app,env:{...process.env,HINT_E2E_PORT:port},stdio:['ignore','pipe','pipe'],windowsHide:true,detached:process.platform==='linux'});
let log = '', timedOut = false;
child.stdout.on('data', b => {log += b; process.stdout.write(b);});
child.stderr.on('data', b => {log += b; process.stderr.write(b);});
let forceTimer;
const timer=setTimeout(()=>{
  timedOut=true;
  if(process.platform==='linux'){
    try{process.kill(-child.pid,'SIGTERM');}catch{}
    forceTimer=setTimeout(()=>{try{process.kill(-child.pid,'SIGKILL');}catch{}},5000);
  }else spawn('taskkill',['/PID',String(child.pid),'/T','/F'],{windowsHide:true,stdio:'ignore'});
},480_000);
const exitCode=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);});clearTimeout(timer);clearTimeout(forceTimer);
await writeFile(path.join(out,'console.log'),log);
await writeFile(path.join(out,'execution.json'),JSON.stringify({head,diagnosticScriptSha256,runtimeBaseline:baseline,platform:process.platform,node:process.version,localSmoke,expectedInputs:expected,originalTestSha256:sourceHash,bound:{phases,invocations:4,workers:1,retries:0,repeatEach:1,phaseWaitMs:5000,seconds:480,terminationGraceSeconds:5},started,finished:new Date().toISOString(),exitCode,timedOut,command:[process.execPath,...args]},null,2));
process.exitCode=timedOut?124:(exitCode??1);
