import { useLayoutEffect, useRef, useState, type ChangeEvent, type CSSProperties, type RefObject } from "react";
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
import { birthTimeLabel } from "./ProfileCard";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { clearProfilePicture, prepareProfilePicture, saveProfilePicture, useProfilePicture } from "../../../lib/profilePicture";
import { triggerFeedback } from "../../../lib/feedback";

const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

type Point = readonly [x: number, y: number];
type SkyLayout = { width: number; height: number; line: Point[]; tail: Point[]; sign: PlacedSign | null };
const points = (list: readonly Point[]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/**
 * The sky is measured, not laid out by hand. The person's constellation fills
 * the empty column beside the three places, below their name and kept clear of
 * every word; a thread leaves the portrait along the page's left edge for its
 * nearest star, and a dotted
 * tail runs from its lowest star to Hint in the dock (or under the page, where
 * the page is taller than the phone). Measuring keeps it true on every phone,
 * language and text size.
 */
function useSkyLayout(root: RefObject<HTMLElement | null>, figure: Figure): SkyLayout | null {
  const [layout, setLayout] = useState<SkyLayout | null>(null);
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const measure = () => {
      const box = node.getBoundingClientRect();
      const portrait = node.querySelector<HTMLElement>(".me-medallion")?.getBoundingClientRect();
      const you = node.querySelector<HTMLElement>(".me-sky-you")?.getBoundingClientRect();
      const rows = [...node.querySelectorAll<HTMLElement>(".me-sky-place")].map(row => row.getBoundingClientRect());
      const words = [...node.querySelectorAll<HTMLElement>(".me-sky-place-copy")].map(copy => copy.getBoundingClientRect().left);
      if (!portrait || !you || !rows.length || !words.length || !box.width) return;
      // The column under the name, left of the place words, down past the last place where nothing is written.
      const top = you.bottom - box.top + 10;
      const right = Math.min(...words) - box.left - 10;
      const sign = placeSign(figure, { left: 4, top, width: right - 4, height: rows[rows.length - 1]!.bottom - box.top + 36 - top });
      const [x, y] = [portrait.left - box.left + portrait.width / 2, portrait.top - box.top + portrait.height / 2];
      const start: Point = [x - portrait.width * .433, y + portrait.width * .25];
      const stars: Point[] = sign?.stars.map(star => [star.x, star.y] as const) ?? [[24, top + 20]];
      const first = stars.reduce((best, star) => Math.hypot(star[0] - start[0], star[1] - start[1]) < Math.hypot(best[0] - start[0], best[1] - start[1]) ? star : best);
      const last = stars.reduce((low, star) => (star[1] > low[1] ? star : low));
      // The dock stays put while the page scrolls, so its place is taken as if the page were at the top.
      const hint = document.querySelector<HTMLElement>('[data-featured="true"]')?.getBoundingClientRect();
      const scrolled = node.closest<HTMLElement>(".hint-app-scroll")?.scrollTop ?? 0;
      const end = Math.max(box.height - 4, hint ? hint.top - 26 - (box.top + scrolled) : 0);
      // The thread keeps to the page's left edge past the name and birth details, then turns in to the sign.
      const edge = 14;
      const line: Point[] = [start, [edge, start[1] + 28], [edge, Math.max(start[1] + 28, first[1] - 18)], first];
      setLayout({ width: box.width, height: box.height, sign, line, tail: [last, [last[0] + 10, last[1] + 40], [box.width / 2, end]] });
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
 * constellation (or a photo they chose), their name and birth details, and the
 * same constellation again, large and slowly twinkling, beside the three
 * places that are theirs. The sign is shown by the drawing, never written out.
 */
export function ProfileSky({ profile, onEdit, sun: calculated, lettersKept, reveal = false }: {
  profile: Profile | null;
  onEdit: () => void;
  /** The Sun sign from a calculated chart, when there is one. */
  sun: ZodiacSign | null;
  lettersKept: number;
  /** Play the arrival once: the portrait, then the thread, then the sign's stars. */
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
      {sky && <>
        <polyline className="me-thread-line" points={points(sky.line)} pathLength={1} />
        <polyline className="me-thread-tail" points={points(sky.tail)} />
        {sky.sign && <g className="me-sign" data-sign={sun ?? undefined} data-turned={sky.sign.turned || undefined}>
          {sky.sign.lines.map(([from, to], index) => {
            const a = sky.sign!.stars[from]!, b = sky.sign!.stars[to]!;
            return <line key={`${from}-${to}`} className="me-sign-line" x1={a.x} y1={a.y} x2={b.x} y2={b.y} pathLength={1} style={{ "--i": index } as CSSProperties} />;
          })}
          {/* Each star breathes at its own slow pace, so the sign twinkles without ever pulsing as one. */}
          {sky.sign.stars.map((star, index) => <g key={index} className="me-sign-star" style={{ "--i": index, "--d": `${(4.4 + (index * 1.37) % 2.8).toFixed(2)}s` } as CSSProperties}>
            <g className="me-sign-twinkle"><circle className="me-sign-glow" cx={star.x} cy={star.y} r={star.r * 2.1} /><circle cx={star.x} cy={star.y} r={star.r} /></g>
          </g>)}
        </g>}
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
