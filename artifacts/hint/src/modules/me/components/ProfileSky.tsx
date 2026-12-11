import { useId, useLayoutEffect, useRef, useState, type ChangeEvent, type CSSProperties, type RefObject } from "react";
import { ArrowRight, Camera, ImagePlus, Pencil, Sparkles } from "lucide-react";
import { Link } from "wouter";
import type { Profile } from "@workspace/api-client-react";
import { useLanguage } from "../../../lib/i18n";
import { useLocalAccount } from "../../../lib/auth";
import { validBirthDate } from "../../../lib/birthDetails";
import { useCardCollection } from "../../../shared/hooks/useCardCollection";
import type { ZodiacSign } from "../../../types/astrology";
import { signName } from "../../astrology/astrologyLibrary";
import { ME_COPY, ME_LOCALES } from "../meCopy";
import { Constellation, UNWRITTEN, ZODIAC_FIGURES, sunSignFromDate, type Figure } from "./Constellation";
import { placeSign, type PlacedSign } from "./profileSign";
import { textClearance, type TextBox } from "../../../components/app/constellationBackground";
import { birthTimeLabel } from "./ProfileCard";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { clearProfilePicture, prepareProfilePicture, saveProfilePicture, useProfilePicture } from "../../../lib/profilePicture";
import { triggerFeedback } from "../../../lib/feedback";

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

type SkyLayout = { width: number; height: number; sign: PlacedSign | null; words: TextBox[]; shown: number[] };

/** How much of the page's width, from the left, the sign may take. */
const SIGN_WIDTH = 0.6;
/** How far past its glow a star of the sign starts to fade out near words, in px. */
const CLEARANCE = 10;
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
 * The person's sign stands tall down the whole left side of Profile, under
 * everything on the page, as real stars glinting where the constellation's
 * stars are; now and then they join into the figure. It reads as theirs. It is measured,
 * not laid out by hand: the words, icons and portrait on the page are found on
 * every layout, the sign's lines fade to a faint trace behind each of them, and
 * a star that would sit on or near them stays dark. So it can shine without
 * covering anything people read, on every phone, language and text size.
 */
function useSkyLayout(root: RefObject<HTMLElement | null>, figure: Figure): SkyLayout | null {
  const [layout, setLayout] = useState<SkyLayout | null>(null);
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const measure = () => {
      const box = node.getBoundingClientRect();
      const svg = node.querySelector<SVGSVGElement>(".me-thread");
      const portrait = node.querySelector<HTMLElement>(".me-medallion")?.getBoundingClientRect();
      if (!svg || !portrait || !box.width || !box.height) return;
      // From under the portrait down to just above the dock, the full width; the sign settles into the lower left.
      // The dock stays put while the page scrolls, so its place is taken as if the page were at the top.
      const dock = document.querySelector<HTMLElement>("[data-app-tabbar]")?.getBoundingClientRect();
      const scrolled = node.closest<HTMLElement>(".hint-app-scroll")?.scrollTop ?? 0;
      const top = 4;
      const bottom = Math.max(box.height - 4, dock ? dock.top - (box.top + scrolled) - 10 : 0);
      const sign = placeSign(figure, { left: 2, top, width: box.width * SIGN_WIDTH, height: bottom - top },
        { pad: 14, align: "left", size: [1.7, 2.4, 6], turn: "stand" });
      const words = readSkyWords(node, svg);
      const shown = sign?.stars.map(star => textClearance(words, star.x, star.y, star.r * 2.6 + CLEARANCE)) ?? [];
      setLayout({ width: box.width, height: Math.max(box.height, bottom + 8), sign, words, shown });
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(node);
    return () => { window.removeEventListener("resize", measure); observer?.disconnect(); };
  }, [root, figure]);
  return layout;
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
  const sky = useSkyLayout(root, sun ? ZODIAC_FIGURES[sun] : UNWRITTEN);
  const mask = `me-sign-clear-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const picture = useProfilePicture();
  const pictureInput = useRef<HTMLInputElement>(null);
  const [pictureProblem, setPictureProblem] = useState<string | null>(null);
  const choosePicture = () => pictureInput.current?.click();
  async function keepPicture(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // The same photo can be chosen again after a problem.
    event.target.value = "";
    if (!file) return;
    try {
      const prepared = await prepareProfilePicture(file);
      if (!saveProfilePicture(prepared)) { setPictureProblem(copy.pictureNotSaved); triggerFeedback("warning"); return; }
      setPictureProblem(null);
      triggerFeedback("success");
    } catch {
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
  ];

  return <section ref={root} className="me-sky" aria-labelledby="me-sky-name" data-sign={sun ?? undefined} data-reveal={reveal || undefined}>
    <svg className="me-thread" aria-hidden="true" focusable="false" width={sky?.width ?? 0} height={sky?.height ?? 0}>
      {sky?.sign && <>
        {/* Behind everything people read, the joining lines fade to a trace, so the words stay clear. */}
        <defs><radialGradient id={`${mask}-glow`}><stop offset="0" className="me-sign-glow-core" /><stop offset="1" className="me-sign-glow-edge" /></radialGradient>
        <mask id={mask} maskUnits="userSpaceOnUse" x={0} y={0} width={sky.width} height={sky.height}>
          <rect width={sky.width} height={sky.height} fill="white" />
          {sky.words.map((word, index) => <rect key={index} x={word.left - 8} y={word.top - 6} width={word.right - word.left + 16} height={word.bottom - word.top + 12} rx={7} fill="#2e2e2e" />)}
        </mask></defs>
        <g className="me-sign" mask={`url(#${mask})`} data-sign={sun ?? undefined} data-turned={sky.sign.turned || undefined}>
          {/* Now and then the stars join into their figure, then let go again. */}
          {sky.sign.lines.map(([from, to], index) => {
            const a = sky.sign!.stars[from]!, b = sky.sign!.stars[to]!;
            return <line key={`${from}-${to}`} className="me-sign-line" x1={a.x} y1={a.y} x2={b.x} y2={b.y} pathLength={1} style={{ "--i": index } as CSSProperties} />;
          })}
          {/* Real stars, each glinting at its own slow pace, so the sign shimmers without ever pulsing as one. */}
          {sky.sign.stars.map((star, index) => {
            const glint = star.r * 5;
            return <g key={index} className="me-sign-place" opacity={sky.shown[index]!.toFixed(2)} data-shown={sky.shown[index]! > .05 || undefined}>
              <g className="me-sign-star" style={{ "--i": index, "--d": `${(5.6 + (index * 1.73) % 3.6).toFixed(2)}s` } as CSSProperties}>
                <g className="me-sign-twinkle">
                  <circle className="me-sign-glow" cx={star.x} cy={star.y} r={star.r * 3.4} fill={`url(#${mask}-glow)`} />
                  <path className="me-sign-spark" d={GLINT} transform={`translate(${(star.x - glint / 2).toFixed(1)} ${(star.y - glint / 2).toFixed(1)}) scale(${(glint / 16).toFixed(3)})`} />
                </g>
              </g>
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
          <DropdownMenuItem className="me-portrait-option" onSelect={() => { clearProfilePicture(); setPictureProblem(null); }} data-testid="button-use-constellation"><Sparkles size={16} aria-hidden="true" />{copy.useConstellation}</DropdownMenuItem>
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
