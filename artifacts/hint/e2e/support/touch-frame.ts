export type TouchPhase = { name: string; min: number; max: number };

/** Serialized into the page before navigation. No imported helpers or animation control. */
export function armTouchFrame({ requested, synthetic = false }: { requested: TouchPhase; synthetic?: boolean }) {
  const win = window as typeof window & { __touchFrameResult?: any };
  const started = performance.now(), waitLimitMs = 5000;
  const observations: any[] = [];
  let frame = 0, done = false, scrolled = false;
  const finish = (result: any) => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    clearTimeout(deadline);
    win.__touchFrameResult = { requested, synthetic, started, finished: performance.now(), waitLimitMs, observations, ...result };
  };
  const deadline = setTimeout(() => finish({ outcome: 'uncaptured', reason: 'observer-deadline' }), waitLimitMs);
  const stateOf = (svg: Element) => {
    const entrance = svg.closest('.astro-page-enter');
    const animations = entrance?.getAnimations().filter(a => (a as CSSAnimation).animationName === 'astro-page-appear') ?? [];
    const animation = animations.length === 1 ? animations[0] : null;
    const timing = animation?.effect?.getComputedTiming();
    const now = performance.now();
    const startTime = typeof animation?.startTime === 'number' ? animation.startTime : null;
    const duration = typeof timing?.duration === 'number' ? timing.duration : null;
    const elapsed = startTime === null ? null : now - startTime - Number(timing?.delay ?? 0);
    const transform = entrance ? getComputedStyle(entrance).transform : 'none';
    const keys = animation?.effect instanceof KeyframeEffect ? animation.effect.getKeyframes() : [];
    const translation = (value: string) => new DOMMatrix(value === 'none' ? undefined : value).m42;
    return { now, phase: timing?.progress ?? null, startTime, duration, elapsed,
      wallPhase: elapsed !== null && duration ? elapsed / duration : null,
      playState: animation?.playState ?? null, playbackRate: animation?.playbackRate ?? null,
      documentTimeline: animation?.timeline === document.timeline, transform,
      translationY: translation(transform),
      fromY: keys.length === 2 ? translation(String(keys[0].transform ?? 'none')) : null,
      toY: keys.length === 2 ? translation(String(keys[1].transform ?? 'none')) : null };
  };
  const inWindow = (state: ReturnType<typeof stateOf>) => {
    if (synthetic) return true;
    if (!state.documentTimeline || state.playbackRate !== 1 || state.phase === null || state.wallPhase === null) return false;
    if (requested.name === 'settled-control') return state.phase === 1 && state.wallPhase >= 1 &&
      state.playState === 'finished' && state.toY !== null && state.translationY === state.toY;
    return state.playState === 'running' && state.phase >= requested.min && state.phase <= requested.max &&
      state.wallPhase >= requested.min && state.wallPhase <= requested.max && state.fromY !== null && state.toY !== null &&
      state.translationY > Math.min(state.fromY, state.toY) && state.translationY < Math.max(state.fromY, state.toY);
  };
  const poll = (frameAt: number) => {
    try {
      if (performance.now() - started >= waitLimitMs) return finish({ outcome: 'uncaptured', reason: 'observer-deadline' });
      const svg = document.querySelector('[data-testid="astro-wheel"]');
      const target = svg?.querySelector('[data-body="mars"] [role="button"]');
      if (!svg || !target) { frame = requestAnimationFrame(poll); return; }
      if (!scrolled) { svg.scrollIntoView({ block: 'center', behavior: 'instant' }); scrolled = true; }
      const state = stateOf(svg);
      const ready = document.fonts.status === 'loaded' && target.getBoundingClientRect().width > 0;
      observations.push({ frameAt, ready, ...state });
      if (ready && inWindow(state)) return sample(svg, target, frameAt, state);
      if (!synthetic && requested.name !== 'settled-control' &&
          ((state.phase !== null && state.phase > requested.max) || (state.wallPhase !== null && state.wallPhase > requested.max))) {
        return finish({ outcome: 'uncaptured', reason: 'requested-window-passed' });
      }
      frame = requestAnimationFrame(poll);
    } catch (error) { finish({ outcome: 'error', reason: String(error) }); }
  };
  const sample = (svg: Element, target: Element, frameAt: number, before: ReturnType<typeof stateOf>) => {
    const entrance = svg.closest('.astro-page-enter');
    const geometry = () => {
      const circle = target.querySelector('.astro-wheel-hit') as SVGGraphicsElement | null;
      const matrix = circle?.getScreenCTM();
      return { box: target.getBoundingClientRect().toJSON(), circleBox: circle?.getBoundingClientRect().toJSON(),
        ctm: matrix ? [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f] : null,
        transform: entrance ? getComputedStyle(entrance).transform : 'none' };
    };
    const hits: any[] = [];
    const probe = (dx: number, dy: number, distance: number) => {
      const pre = geometry(), at = performance.now();
      const x = pre.box.x + pre.box.width / 2 + dx * distance;
      const y = pre.box.y + pre.box.height / 2 + dy * distance;
      const top = document.elementFromPoint(x, y);
      const dot = !!top?.classList.contains('astro-traditional-anchor-hit');
      const body = dot ? top?.getAttribute('data-body') ?? null : target.contains(top) ? 'mars' : null;
      const post = geometry(), ended = performance.now();
      const stable = JSON.stringify(pre) === JSON.stringify(post);
      hits.push({ dx, dy, distance, x, y, at, ended, pre, post, stable, body, dot,
        receiver: top ? { tag: top.tagName, class: top.getAttribute('class'), body: top.closest('[data-body]')?.getAttribute('data-body') ?? null } : null });
      return body === 'mars';
    };
    const centerOwned = probe(0, 0, 0);
    // Retain every half-pixel sample, including points after a miss, as evidence.
    // Reach remains contiguous from the center: later successes cannot repair a hole.
    const reach = (dx: number, dy: number) => {
      let owned = 0, interrupted = !centerOwned;
      for (let d = 0.5; d <= 22; d += 0.5) {
        const hit = probe(dx, dy, d);
        if (!hit) interrupted = true;
        if (!interrupted) owned = d;
      }
      return owned;
    };
    const horizontal = reach(-1, 0) + reach(1, 0);
    const vertical = reach(0, -1) + reach(0, 1);
    const after = stateOf(svg), first = hits[0].pre, last = hits[hits.length - 1].post;
    const reasons: string[] = [];
    if (!inWindow(before) || !inWindow(after)) reasons.push('phase-or-wall-clock-outside-window');
    if (!hits.every(hit => hit.stable) || JSON.stringify(first) !== JSON.stringify(last)) reasons.push('geometry-changed-during-frame');
    // A callback can overrun its frame even though rAF has not run again.
    if (after.now - frameAt > 16) reasons.push('frame-budget-exceeded');
    if (after.now - started >= waitLimitMs) reasons.push('observer-deadline');
    finish({ outcome: reasons.length ? 'inconclusive' : 'sampled', frameAt, before, after, reasons,
      callbackMs: after.now - frameAt, hits, centerOwned, horizontal, vertical,
      note: 'Sequential current-center/hit/readback probes in one rAF callback; validated geometry is not an atomic browser API. No resampling or animation control.' });
  };
  frame = requestAnimationFrame(poll);
}

/** Shared by app assertions and isolated detector controls. Never tolerates a sub-44 result. */
export function touchFrameFailures(result: any): string[] {
  const failures: string[] = [];
  if (result.outcome !== 'sampled') failures.push(`coverage: ${result.outcome}: ${result.reason ?? result.reasons?.join(', ')}`);
  if (!result.hits || result.hits.length !== 177) failures.push('coverage: all 177 center/axial probes required');
  if (result.hits?.some((hit: any) => ![hit.pre.box.width, hit.pre.box.height, hit.post.box.width, hit.post.box.height].every(value => value >= 44))) failures.push('target dimensions below 44 px');
  if (result.hits?.some((hit: any) => Math.max(hit.pre.box.width, hit.pre.box.height, hit.post.box.width, hit.post.box.height) >= 47)) failures.push('target dimensions exceed original size bound');
  if (!result.centerOwned) failures.push('center receiver is not Mars');
  if (!(result.horizontal >= 44)) failures.push(`horizontal owned reach ${result.horizontal} is below 44 px`);
  if (!(result.vertical >= 44)) failures.push(`vertical owned reach ${result.vertical} is below 44 px`);
  return failures;
}
