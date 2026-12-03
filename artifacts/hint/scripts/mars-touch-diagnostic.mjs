import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Bounded receiver observations; the production wheel and its regression test stay unchanged.
const localSmoke = process.argv.includes('--local-smoke');
if (process.platform !== 'linux' && !localSmoke) throw new Error('Linux is required; --local-smoke is explicitly non-Linux evidence');
const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim();
const app = path.join(root, 'artifacts/hint');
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
replaceOnce('return wheel.evaluate(svg => {', `return wheel.evaluate(svg => {
    const measuredAt = performance.now();
    const axial: any[] = [];
    let lastReceiver: Element | null = null;
    const describe = (el: Element | null) => el ? { tag: el.tagName, class: el.getAttribute('class'), body: el.closest('[data-body]')?.getAttribute('data-body') ?? null, label: el.closest('[role="button"]')?.getAttribute('aria-label') ?? null } : null;
    const state = () => {
      const entrance = svg.closest('.astro-page-enter');
      return { transform: entrance ? getComputedStyle(entrance).transform : null,
        animations: (entrance?.getAnimations() ?? []).map(a => ({ currentTime: a.currentTime, playState: a.playState, timing: a.effect?.getComputedTiming() })) };
    };`);
replaceOnce('const top = document.elementFromPoint(x, y);', 'const top = document.elementFromPoint(x, y); lastReceiver = top;');
replaceOnce('const got = receiver(button.x + dx * d, button.y + dy * d);', `const got = receiver(button.x + dx * d, button.y + dy * d);
        if (button.body === 'mars') {
          const started = performance.now();
          const circle = button.el.querySelector('.astro-wheel-hit') as SVGCircleElement;
          const matrix = circle.getScreenCTM();
          axial.push({ distance: d, dx, dy, x: button.x + dx * d, y: button.y + dy * d,
            capturedCenter: {x:button.x,y:button.y}, originalSize: {width:button.width,height:button.height},
            measuredAt: started, actualReceiver: describe(lastReceiver), originalReceiver: got,
            receiverStackAfterOriginalHit: document.elementsFromPoint(button.x+dx*d,button.y+dy*d).slice(0,5).map(describe),
            currentBox: button.el.getBoundingClientRect().toJSON(), circleBox: circle.getBoundingClientRect().toJSON(),
            ctm: matrix ? {a:matrix.a,b:matrix.b,c:matrix.c,d:matrix.d,e:matrix.e,f:matrix.f} : null,
            radius: circle.r.baseVal.value, state: state(),
            neighbours: buttons.filter(other => other !== button).map(other => ({body:other.body,x:other.x,y:other.y,distance:Math.hypot(other.x-button.x,other.y-button.y)})).sort((a,b)=>a.distance-b.distance).slice(0,3),
            captureCostMs: performance.now()-started });
        }`);
replaceOnce('      strays,\n      buttons:', '      diagnostic: { measuredAt, axial },\n      strays,\n      buttons:');
replaceOnce('async function expectTouchReach(wheel: Locator, info: TestInfo, label: string) {', 'async function expectTouchReach(wheel: Locator, info: TestInfo, label: string, observation: Awaited<ReturnType<typeof measure>>) {');
replaceOnce('const { buttons, strays } = await measure(wheel);', 'const { buttons, strays } = observation;');
spec = spec.replace('from "./fixtures"', `from ${JSON.stringify(path.join(app, 'e2e/fixtures').replaceAll('\\', '/'))}`);
spec += `
for (const mode of ['moving-1','moving-2','moving-3','settled-control']) {
 test('Mars receiver '+mode, async ({page}, info) => {
  const wheel = await openChart(page, 'spread', {theme:'bright',reduced:false});
  if (mode === 'settled-control') await wheel.evaluate(async svg => {
    await Promise.allSettled((svg.closest('.astro-page-enter')?.getAnimations() ?? []).filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime ?? Infinity)).map(a=>a.finished));
  });
  const observed = await measure(wheel);
  await info.attach('mars-receiver-observations', {contentType:'application/json',body:JSON.stringify({mode,observation:observed,instrumentation:'The original receiver is called once per sampled point; recording adds DOM/animation reads after that result. Timing perturbation is possible. No synthetic failure or target-size change.'})});
  const miss = observed.diagnostic.axial.find((p:any)=>p.originalReceiver.body!=='mars');
  if(miss){
    await page.evaluate(()=>{
      (window as any).__marsTapEvents=[];
      for(const type of ['pointerdown','pointerup','touchstart','click'])document.addEventListener(type,event=>{
        const e=event as PointerEvent;const target=event.target as Element;
        (window as any).__marsTapEvents.push({type,trusted:event.isTrusted,x:e.clientX,y:e.clientY,tag:target.tagName,class:target.getAttribute('class'),body:target.closest('[data-body]')?.getAttribute('data-body'),label:target.closest('[role="button"]')?.getAttribute('aria-label')});
      },{capture:true});
    });
    const beforeTap=await page.evaluate(({x,y})=>{const target=document.elementFromPoint(x,y);return {time:performance.now(),receiver:{tag:target?.tagName,class:target?.getAttribute('class'),body:target?.closest('[data-body]')?.getAttribute('data-body')},transform:getComputedStyle(document.querySelector('.astro-page-enter')!).transform};},{x:miss.x,y:miss.y});
    let error:string|null=null;
    try{await page.touchscreen.tap(miss.x,miss.y);}catch(e){error=String(e);}
    const events=await page.evaluate(()=>(window as any).__marsTapEvents);
    await info.attach('mars-trusted-tap',{contentType:'application/json',body:JSON.stringify({coordinate:{x:miss.x,y:miss.y},beforeTap,events,error,note:'Same original coordinates; motion may have advanced before the trusted tap. No event cancellation or synthetic dispatch.'})});
    if(error)throw new Error(error);
  }else await info.attach('mars-trusted-tap',{contentType:'application/json',body:JSON.stringify({performed:false,reason:'No original sampled endpoint missed Mars'})});
  const {buttons}=await expectTouchReach(wheel,info,'spread',observed);
  const roomy=buttons.filter(button=>button.nearest>=45);
  expect(roomy.length).toBeGreaterThan(0);
  for(const button of roomy)expect(Math.min(button.horizontalAxisOwnedSpanPx,button.verticalAxisOwnedSpanPx),button.name+' owned span on both axes').toBeGreaterThanOrEqual(44);
 });
}
`;
await writeFile(path.join(generated, 'receiver.spec.ts'), spec);
const port = '5188';
const config = `const path=require('node:path'); const app=${JSON.stringify(app)};
const original=require(path.join(app,'playwright.production.config.ts')).default;
module.exports={...original,testDir:__dirname,testMatch:'receiver.spec.ts',outputDir:${JSON.stringify(path.join(out, 'artifacts'))},workers:1,retries:0,repeatEach:1,projects:[original.projects.find(p=>p.name==='iphone-se')],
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
await writeFile(path.join(out,'execution.json'),JSON.stringify({head,runtimeBaseline:baseline,platform:process.platform,node:process.version,localSmoke,expectedInputs:expected,originalTestSha256:sourceHash,bound:{moving:3,settled:1,workers:1,retries:0,seconds:480},started,finished:new Date().toISOString(),exitCode,timedOut,command:[process.execPath,...args]},null,2));
process.exitCode=timedOut?124:(exitCode??1);
