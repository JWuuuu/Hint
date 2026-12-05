import { createHash } from 'node:crypto';
import { execFileSync, spawn } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

// Bounded receiver observations; the production wheel and its regression test stay unchanged.
const generateOnly = process.argv.includes('--generate-only');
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
if (sourceHash !== 'a636ced60cc47fdcef251f8996ea10761e3ba6319619071fce6b58f31a39f46d') throw new Error('The original wheel test changed');
const localControls = process.argv.includes('--local-controls');
if (localControls && !localSmoke) throw new Error('Synthetic detector controls require --local-smoke');
const helper = path.join(app, 'e2e/support/touch-frame.ts');
const frameHelperSha256 = createHash('sha256').update(await readFile(helper)).digest('hex');
const phases = [
  { name: 'early', min: 0.1, max: 0.3 },
  { name: 'middle', min: 0.4, max: 0.6 },
  { name: 'late', min: 0.7, max: 0.9 },
  { name: 'settled-control', min: 1, max: 1 },
];
// Reuse the original fictional fixture and opening sequence verbatim. The sampler
// is armed before navigation so visibility/font/protocol waits cannot hide early phases.
const marker = '/** Measures real hit-testing, not only boxes:';
if (source.split(marker).length !== 2) throw new Error('Original fixture boundary changed');
let spec = source.split(marker)[0].replace('from "./fixtures"', `from ${JSON.stringify(path.join(app, 'e2e/fixtures').replaceAll('\\', '/'))}`);
spec += `
import { armTouchFrame, touchFrameFailures } from ${JSON.stringify(helper.replaceAll('\\', '/'))};
for (const requested of ${JSON.stringify(phases)}) {
 test('Mars current-frame '+requested.name, async ({page}, info) => {
  await page.addInitScript(armTouchFrame, {requested});
  await openChart(page, 'spread', {theme:'bright',reduced:false});
  await page.waitForFunction(() => !!(window as any).__touchFrameResult, undefined, {timeout:6000});
  const observed=await page.evaluate(() => (window as any).__touchFrameResult);
  const failures=touchFrameFailures(observed);
  await info.attach('mars-current-frame',{contentType:'application/json',body:JSON.stringify({mode:requested.name,observed,failures})});
  // Uncaptured or invalid timing is a failure, not a skipped/passing phase.
  // A current-center miss remains a failure; no retry/reopen or fallback center.
  expect(failures, 'Strict 44 px current-frame touch coverage').toEqual([]);
 });
}
`;
if (localControls) spec += `
for(const control of ['full-size','undersized','obstructed','moving-geometry']) {
 test('Isolated receiver detector '+control, async({page},info)=>{
  // These mutations affect a synthetic document only, never the application.
  const radius=control==='undersized'?21.75:22.25;
  await page.setContent('<style>body{margin:0}</style><svg data-testid="astro-wheel" width="375" height="667"><g data-body="mars"><g role="button" aria-label="Mars"><circle class="astro-wheel-hit" cx="180" cy="300" r="'+radius+'" fill="transparent" pointer-events="all"/></g></g>'+(control==='obstructed'?'<rect x="201.75" y="290" width="5" height="20" fill="transparent" pointer-events="all"/>':'')+'</svg>');
  if(control==='moving-geometry')await page.evaluate(()=>{
   const target=document.querySelector('[role="button"]')!;
   const original=target.getBoundingClientRect.bind(target);let reads=0;
   target.getBoundingClientRect=()=>{if(++reads===3)target.setAttribute('transform','translate(0 -1)');return original();};
  });
  await page.evaluate(armTouchFrame,{requested:{name:'settled-control',min:1,max:1},synthetic:true});
  await page.waitForFunction(() => !!(window as any).__touchFrameResult, undefined, {timeout:6000});
  const observed=await page.evaluate(() => (window as any).__touchFrameResult);
  const failures=touchFrameFailures(observed);
  await info.attach('isolated-detector-control',{contentType:'application/json',body:JSON.stringify({control,observed,failures})});
  if(control==='full-size')expect(failures).toEqual([]);
  else if(control==='undersized'){
   expect(failures).toContain('target dimensions below 44 px');
   expect(observed.horizontal).toBeLessThan(44);expect(observed.vertical).toBeLessThan(44);
  }else if(control==='obstructed'){
   expect(observed.hits[0].pre.box.width).toBeGreaterThanOrEqual(44);
   expect(observed.centerOwned).toBe(true);
   expect(observed.horizontal).toBeLessThan(44);
   expect(failures.some((failure:string)=>failure.startsWith('horizontal owned reach'))).toBe(true);
  }else{
   expect(observed.reasons).toContain('geometry-changed-during-frame');
   expect(failures.some((failure:string)=>failure.startsWith('coverage: inconclusive'))).toBe(true);
  }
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
if (generateOnly) {
  if (!localSmoke) throw new Error('Generation-only checks require --local-smoke');
  console.log(JSON.stringify({ generated, diagnosticScriptSha256, frameHelperSha256, browserInvocations: 0 }));
  process.exit(0);
}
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
await writeFile(path.join(out,'execution.json'),JSON.stringify({head,diagnosticScriptSha256,frameHelperSha256,runtimeBaseline:baseline,platform:process.platform,node:process.version,localSmoke,localControls,expectedInputs:expected,originalTestSha256:sourceHash,bound:{phases,invocations:localControls?8:4,workers:1,retries:0,repeatEach:1,phaseWaitMs:5000,seconds:480,terminationGraceSeconds:5},started,finished:new Date().toISOString(),exitCode,timedOut,command:[process.execPath,...args]},null,2));
process.exitCode=timedOut?124:(exitCode??1);
