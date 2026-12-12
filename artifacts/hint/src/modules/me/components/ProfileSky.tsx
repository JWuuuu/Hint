import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type RefObject } from "react";
import { ArrowRight, Camera, ImagePlus, Pencil, Sparkles } from "lucide-react";
import { Link } from "wouter";
import type { Profile } from "@workspace/api-client-react";
import { useLanguage } from "../../../lib/i18n";
import { useLocalAccount } from "../../../lib/auth";
import { getAnonId } from "../../../lib/identity";
import { validBirthDate } from "../../../lib/birthDetails";
import { roomClosed } from "../../../lib/releaseFeatures";
import { useCardCollection } from "../../../shared/hooks/useCardCollection";
import type { ZodiacSign } from "../../../types/astrology";
import { signName } from "../../astrology/astrologyLibrary";
import { ME_COPY, ME_LOCALES } from "../meCopy";
import { Constellation, SIMPLE_FIGURES, UNWRITTEN, ZODIAC_FIGURES, sunSignFromDate, type Figure } from "./Constellation";
import { placeSignClear, starSpacing, traceSign, type PlacedSign } from "./profileSign";
import { textClearance, type TextBox } from "../../../components/app/constellationBackground";
import { birthTimeLabel } from "./ProfileCard";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { clearProfilePicture, prepareProfilePicture, saveProfilePicture, useProfilePicture } from "../../../lib/profilePicture";
import { triggerFeedback } from "../../../lib/feedback";

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

type SkyLayout = { width: number; height: number; sign: PlacedSign | null; words: TextBox[]; shown: number[] };

/** How far past its glow a star of the sign starts to fade out near words, in px. */
const CLEARANCE = 10;
/** Below this spacing between neighbouring stars (px), or this share of the sign lit, a sign with a simpler figure uses it. */
const ROOMY_PX = 30, CLEAR_SHARE = 0.8;
/** A real star's glint: four soft rays, in a 16 px box. */
const GLINT = "M8 .8C8.6 5.4 10.6 7.4 15.2 8 10.6 8.6 8.6 10.6 8 15.2 7.4 10.6 5.4 8.6.8 8 5.4 7.4 7.4 5.4 8 .8Z";

/**
 * Every line of words on the sky, every icon and the portrait, in the sign's own px. A place's link is not
 * one box: its words are, so the sign can still shine in the empty column beside them.
 */
function readSkyWords(scope: HTMLElement, svg: SVGSVGElement): TextBox[] {
  const origin = svg.getBoundingClientRect();
  if (!origin.width || !origin.height) return [];
  const sx = svg.clientWidth / origin.width || 1, sy = svg.clientHeight / origin.height || 1;
  const boxes: TextBox[] = [];
  const add = (rect: DOMRect) => {
    if (rect.width < 1 || rect.height < 1) return;
    boxes.push({ left: (rect.left - origin.left) * sx, top: (rect.top - origin.top) * sy, right: (rect.right - origin.left) * sx, bottom: (rect.bottom - origin.top) * sy });
  };
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
    acceptNode: text => /\S/.test(text.nodeValue ?? "") && !text.parentElement?.closest("svg") ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT,
  });
  const range = document.createRange();
  for (let text = walker.nextNode(); text; text = walker.nextNode()) {
    range.selectNodeContents(text);
    for (const rect of range.getClientRects()) add(rect);
  }
  scope.querySelectorAll<Element>(".me-medallion, svg:not(.me-thread)").forEach(element => add(element.getBoundingClientRect()));
  return boxes;
}

/**
 * The person's sign fills the whole Profile page, edge to edge, under
 * everything on the page, as real stars glinting where the constellation's
 * stars are; now and then they join into the figure. It reads as theirs. It is measured,
 * not laid out by hand: the words, icons and portrait on the page are found on
 * every layout, the sign's lines fade to a faint trace behind each of them, and
 * a star that would sit on or near them stays dark. So it can shine without
 * covering anything people read, on every phone, language and text size.
 */
function useSkyLayout(root: RefObject<HTMLElement | null>, figure: Figure, simple?: Figure): SkyLayout | null {
  const [layout, setLayout] = useState<SkyLayout | null>(null);
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const measure = () => {
      const box = node.getBoundingClientRect();
      const svg = node.querySelector<SVGSVGElement>(".me-thread");
      const portrait = node.querySelector<HTMLElement>(".me-medallion")?.getBoundingClientRect();
      if (!svg || !portrait || !box.width || !box.height) return;
      // The whole page, from the top down to just above the dock; the turn, size and spot are whichever light the most of the sign here.
      // The dock stays put while the page scrolls, so its place is taken as if the page were at the top.
      const dock = document.querySelector<HTMLElement>("[data-app-tabbar]")?.getBoundingClientRect();
      const scrolled = node.closest<HTMLElement>(".hint-app-scroll")?.scrollTop ?? 0;
      const top = 4;
      const bottom = Math.max(box.height - 4, dock ? dock.top - (box.top + scrolled) - 10 : 0);
      const words = readSkyWords(node, svg);
      const lit = (x: number, y: number, r: number) => textClearance(words, x, y, r * 2.6 + CLEARANCE);
      const place = (drawn: Figure) => placeSignClear(drawn, { left: 2, top, width: box.width - 4, height: bottom - top }, lit, { pad: 14, size: [1.7, 2.4, 6], side: "left" });
      let sign = place(figure);
      // A sign whose stars would sit too close together here, or mostly behind words, is drawn as its simpler figure.
      const crowded = sign !== null && (starSpacing(sign.stars) < ROOMY_PX || sign.lit < CLEAR_SHARE);
      if (simple && crowded) sign = place(simple) ?? sign;
      const shown = sign?.stars.map(star => lit(star.x, star.y, star.r)) ?? [];
      setLayout({ width: box.width, height: Math.max(box.height, bottom + 8), sign, words, shown });
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(node);
    return () => { window.removeEventListener("resize", measure); observer?.disconnect(); };
  }, [root, figure, simple]);
  return layout;
}

/** The joining: how long the light takes to run through the sign, how long the joined sign stays, and the quiet between. */
const TRACE_MS = 2600, HOLD_MS = 3400, QUIET_MS = [11000, 17000] as const;
/** In the quiet, a few stars catch the light now and then. */
const SPARK_GAP_MS = [2600, 4400] as const;
const between = ([low, high]: readonly [number, number]) => low + Math.random() * (high - low);

/**
 * The sign's small show. Most of the time it is only stars. Shortly after arriving, and then every so often, the
 * stars join into the figure, line after line from one end, stay a few seconds and let go. In the quiet between, two
 * or three stars flare at a time. Nothing plays while the page is hidden or motion is reduced.
 */
function useSignShow(root: RefObject<HTMLElement | null>, ready: boolean, shown: readonly number[] | undefined, firstJoinMs: number) {
  const [joining, setJoining] = useState(false);
  const [sparks, setSparks] = useState<{ round: number; stars: readonly number[] }>({ round: 0, stars: [] });
  const lit = useRef(shown); lit.current = shown;
  useEffect(() => {
    if (!ready) return;
    let timer = 0;
    const still = () => document.hidden || root.current?.closest<HTMLElement>(".me-page")?.dataset.reducedMotion === "true"
      || Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    const wait = (ms: number, then: () => void) => { timer = window.setTimeout(then, ms); };
    const join = () => {
      if (still()) return wait(4000, join);
      setSparks(previous => ({ round: previous.round, stars: [] }));
      setJoining(true);
      wait(TRACE_MS + HOLD_MS, () => { setJoining(false); quiet(Date.now() + between(QUIET_MS)); });
    };
    const quiet = (until: number) => {
      const gap = between(SPARK_GAP_MS);
      if (Date.now() + gap + 1600 >= until) return wait(Math.max(0, until - Date.now()), join);
      wait(gap, () => {
        if (!still()) {
          const open = (lit.current ?? []).flatMap((value, index) => (value > .5 ? [index] : []));
          const count = 2 + Math.floor(Math.random() * 2);
          const stars = Array.from({ length: Math.min(count, open.length) }, () => open.splice(Math.floor(Math.random() * open.length), 1)[0]!);
          setSparks(previous => ({ round: previous.round + 1, stars }));
        }
        quiet(until);
      });
    };
    wait(firstJoinMs, join);
    return () => { window.clearTimeout(timer); setJoining(false); };
  }, [root, ready, firstJoinMs]);
  return { joining, sparks };
}

/**
 * Profile on one sky, with nothing boxed: the person drawn as their Sun
 * constellation (or a photo they chose), their name and birth details, the
 * three places that are theirs, and the same constellation again, large and
 * slowly twinkling across the lower left of the page. The sign is shown by the
 * drawing, never written out.
 */
export function ProfileSky({ profile, onEdit, sun: calculated, lettersKept, reveal = false }: {
  profile: Profile | null;
  onEdit: () => void;
  /** The Sun sign from a calculated chart, when there is one. */
  sun: ZodiacSign | null;
  lettersKept: number;
  /** Play the arrival once: the portrait, then the sign's lines and stars. */
  reveal?: boolean;
}) {
  const { language, t } = useLanguage();
  const copy = ME_COPY[language];
  const locale = ME_LOCALES[language];
  const account = useLocalAccount();
  const collection = useCardCollection();
  const root = useRef<HTMLElement>(null);
  const name = profile?.name?.trim() || account?.name?.trim() || t("me.guest");
  const hasBirth = Boolean(profile?.birthDate && validBirthDate(profile.birthDate));
  const date = hasBirth
    ? new Intl.DateTimeFormat(locale, { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" })
      .format(new Date(`${profile!.birthDate}T12:00:00Z`))
    : "";
  const time = hasBirth && profile?.birthTime ? birthTimeLabel(profile.birthTime, locale) : null;
  const place = profile?.birthPlace?.trim() || null;
  const sun = calculated ?? (hasBirth ? sunSignFromDate(profile!.birthDate) : null);
  const sky = useSkyLayout(root, sun ? ZODIAC_FIGURES[sun] : UNWRITTEN, sun ? SIMPLE_FIGURES[sun] : undefined);
  const mask = `me-sign-clear-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const placed = sky?.sign ?? null;
  const trace = useMemo(() => (placed ? traceSign(placed.stars, placed.lines, TRACE_MS) : null), [placed]);
  const show = useSignShow(root, Boolean(placed), sky?.shown, reveal ? 3600 : 1800);
  const picture = useProfilePicture();
  const pictureInput = useRef<HTMLInputElement>(null);
  const pictureRevision = useRef(0);
  const [pictureProblem, setPictureProblem] = useState<string | null>(null);
  const choosePicture = () => pictureInput.current?.click();
  function restoreConstellation() {
    pictureRevision.current += 1;
    if (!clearProfilePicture()) {
      setPictureProblem(copy.pictureNotRemoved);
      triggerFeedback("warning");
      return;
    }
    setPictureProblem(null);
  }
  async function keepPicture(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // The same photo can be chosen again after a problem.
    event.target.value = "";
    if (!file) return;
    // A slow photo can finish after another choice or a change of local profile.
    const revision = ++pictureRevision.current;
    const owner = getAnonId();
    const stillCurrent = () => pictureInput.current !== null && pictureRevision.current === revision && getAnonId() === owner;
    try {
      const prepared = await prepareProfilePicture(file);
      if (!stillCurrent()) return;
      if (!saveProfilePicture(prepared, owner)) { setPictureProblem(copy.pictureNotSaved); triggerFeedback("warning"); return; }
      setPictureProblem(null);
      triggerFeedback("success");
    } catch {
      if (!stillCurrent()) return;
      setPictureProblem(copy.pictureFailed);
      triggerFeedback("warning");
    }
  }
  const constellationLabel = sun ? fill(copy.constellationOf, { sign: signName(sun, language) }) : copy.unwrittenSky;
  const portrait = <>
    {picture
      ? <img className="me-portrait-photo" src={picture} alt={copy.yourPicture} draggable={false} />
      : <Constellation sign={sun} reveal={reveal} label={constellationLabel} frame="round" />}
    <span className="me-portrait-badge" aria-hidden="true"><Camera size={14} strokeWidth={1.8} /></span>
  </>;
  const places = [
    { href: "/app/astrology?tab=chart", title: copy.chart, detail: copy.chartDetail },
    { href: "/app/readings", title: copy.keptHeading, detail: lettersKept > 0 ? fill(copy.seeAll, { count: lettersKept }) : copy.readingsNone },
    { href: "/app/collection", title: copy.collection,
      detail: collection.unlocked > 0 ? fill(copy.collectionSummary, { unlocked: collection.unlocked, total: collection.total }) : copy.collectionDetail },
  ].filter(place => !roomClosed(place.href));

  return <section ref={root} className="me-sky" data-own-sky aria-labelledby="me-sky-name" data-sign={sun ?? undefined} data-reveal={reveal || undefined}>
    <svg className="me-thread" aria-hidden="true" focusable="false" width={sky?.width ?? 0} height={sky?.height ?? 0}>
      {sky?.sign && <>
        {/* Behind everything people read, the joining lines fade to a trace, so the words stay clear. */}
        <defs><radialGradient id={`${mask}-glow`}><stop offset="0" className="me-sign-glow-core" /><stop offset="1" className="me-sign-glow-edge" /></radialGradient>
        <mask id={mask} maskUnits="userSpaceOnUse" x={0} y={0} width={sky.width} height={sky.height}>
          <rect width={sky.width} height={sky.height} fill="white" />
          {sky.words.map((word, index) => <rect key={index} x={word.left - 8} y={word.top - 6} width={word.right - word.left + 16} height={word.bottom - word.top + 12} rx={7} fill="#2e2e2e" />)}
        </mask></defs>
        <g className="me-sign" mask={`url(#${mask})`} data-sign={sun ?? undefined} data-turned={sky.sign.turned || undefined} data-join={show.joining || undefined}
          data-stars={sky.sign.stars.length} data-spacing={Math.round(starSpacing(sky.sign.stars))}>
          {/* Now and then the light runs through the sign from one end, line after line, and the figure appears; then it lets go. */}
          <g className="me-sign-lines">{trace?.lines.map(({ from, to, at, draw }) => {
            const a = sky.sign!.stars[from]!, b = sky.sign!.stars[to]!;
            return <line key={`${from}-${to}`} className="me-sign-line" x1={a.x} y1={a.y} x2={b.x} y2={b.y} pathLength={1}
              style={{ "--at": `${at.toFixed(0)}ms`, "--draw": `${draw.toFixed(0)}ms` } as CSSProperties} />;
          })}</g>
          {/* Real stars, each glinting at its own slow pace, so the sign shimmers without ever pulsing as one. */}
          {sky.sign.stars.map((star, index) => {
            const glint = star.r * 5, flare = star.r * 7.5;
            const spot = (size: number) => `translate(${(star.x - size / 2).toFixed(1)} ${(star.y - size / 2).toFixed(1)}) scale(${(size / 16).toFixed(3)})`;
            return <g key={index} className="me-sign-place" opacity={sky.shown[index]!.toFixed(2)} data-shown={sky.shown[index]! > .05 || undefined}
              data-flash={show.sparks.stars.includes(index) ? (show.sparks.round % 2 ? "a" : "b") : undefined}
              style={{ "--reach": `${(trace?.reach[index] ?? 0).toFixed(0)}ms` } as CSSProperties}>
              <g className="me-sign-star" style={{ "--i": index, "--d": `${(5.6 + (index * 1.73) % 3.6).toFixed(2)}s` } as CSSProperties}>
                <g className="me-sign-twinkle">
                  <circle className="me-sign-glow" cx={star.x} cy={star.y} r={star.r * 3.4} fill={`url(#${mask}-glow)`} />
                  <path className="me-sign-spark" d={GLINT} transform={spot(glint)} />
                </g>
              </g>
              {/* The star flares as the light reaches it, and when it catches the light on its own. */}
              <g className="me-sign-flare"><path d={GLINT} transform={spot(flare)} /></g>
            </g>;
          })}
        </g>
      </>}
    </svg>

    <div className="me-sky-you">
      {/* The portrait is their Sun constellation until they choose a photo. Tapping it opens the photo
          picker; with a photo, it offers another photo or the constellation back. */}
      {picture ? <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button type="button" className="me-medallion me-portrait" data-picture="photo" aria-label={copy.changePicture} data-testid="button-profile-picture">{portrait}</button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="center" sideOffset={8} className="me-portrait-menu">
          <DropdownMenuItem className="me-portrait-option" onSelect={choosePicture}><ImagePlus size={16} aria-hidden="true" />{copy.chooseAnother}</DropdownMenuItem>
          <DropdownMenuItem className="me-portrait-option" onSelect={restoreConstellation} data-testid="button-use-constellation"><Sparkles size={16} aria-hidden="true" />{copy.useConstellation}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
        : <button type="button" className="me-medallion me-portrait" data-picture="sky" aria-label={copy.changePicture} onClick={choosePicture} data-testid="button-profile-picture">{portrait}</button>}
      <input ref={pictureInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden="true"
        onChange={event => { void keepPicture(event); }} data-testid="input-profile-picture" />
      {pictureProblem && <p className="me-sky-note me-portrait-problem" role="alert">{pictureProblem}</p>}
      <h2 id="me-sky-name" className="me-sky-name">{name}</h2>
      {hasBirth ? <>
        <p className="me-sky-born">
          <span>{time ? fill(copy.atTime, { date, time }) : date}</span>
          {place && <><br /><span>{place}</span></>}
        </p>
        {!time && <p className="me-sky-note">{copy.unknownTime}</p>}
      </> : <p className="me-sky-born" data-prompt="true">{copy.birthPrompt}</p>}
      <button type="button" className={hasBirth ? "me-sky-edit" : "me-primary me-sky-add"} onClick={onEdit} data-testid="button-edit-profile">
        {hasBirth && <Pencil size={15} aria-hidden="true" />}<span>{hasBirth ? copy.edit : copy.addBirth}</span>
      </button>
    </div>

    <ul className="me-sky-places">
      {places.map((item, index) => <li key={item.href} style={{ "--i": index } as CSSProperties}>
        <Link href={item.href} className="me-sky-place">
          <span className="me-sky-place-copy">
            <strong>{item.title}<ArrowRight size={16} aria-hidden="true" /></strong>
            <span>{item.detail}</span>
          </span>
        </Link>
      </li>)}
    </ul>
  </section>;
}
