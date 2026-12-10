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
import { Constellation, sunSignFromDate } from "./Constellation";
import { birthTimeLabel } from "./ProfileCard";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../../components/ui/dropdown-menu";
import { clearProfilePicture, prepareProfilePicture, saveProfilePicture, useProfilePicture } from "../../../lib/profilePicture";
import { triggerFeedback } from "../../../lib/feedback";

const STAR = "M8 .8C8.6 5.4 10.6 7.4 15.2 8 10.6 8.6 8.6 10.6 8 15.2 7.4 10.6 5.4 8.6.8 8 5.4 7.4 7.4 5.4 8 .8Z";
const fill = (template: string, values: Record<string, string | number>) =>
  template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ""));

/**
 * How the thread wanders for each sign, in px from the left edge: two small
 * stars on the way down from the portrait, then the three stars the places
 * hang on. Every value stays left of the words, so the line never crosses them.
 */
const THREADS: Record<ZodiacSign, readonly number[]> = {
  aries: [28, 44, 20, 50, 70], taurus: [36, 16, 38, 72, 32], gemini: [20, 48, 24, 64, 28], cancer: [44, 20, 52, 24, 60],
  leo: [24, 14, 44, 72, 50], virgo: [48, 26, 62, 30, 16], libra: [18, 40, 66, 44, 22], scorpio: [40, 30, 14, 60, 72],
  sagittarius: [34, 58, 22, 46, 74], capricorn: [52, 30, 18, 40, 68], aquarius: [22, 50, 30, 58, 36], pisces: [42, 18, 56, 26, 64],
};
const UNWRITTEN_THREAD: readonly number[] = [36, 20, 34, 58, 30];

type Point = readonly [x: number, y: number];
type Thread = { width: number; height: number; line: Point[]; tail: Point[] };
const points = (list: Point[]) => list.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

/**
 * The thread is measured, not laid out by hand: it leaves the portrait, passes
 * two small stars, runs through the star beside each place and ends just above
 * Hint in the dock (or under the page, where the page is taller than the
 * phone). Measuring keeps it true on every phone and language.
 */
function useThread(root: RefObject<HTMLElement | null>, wander: readonly number[]): Thread | null {
  const [thread, setThread] = useState<Thread | null>(null);
  useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const measure = () => {
      const box = node.getBoundingClientRect();
      const portrait = node.querySelector<HTMLElement>(".me-medallion")?.getBoundingClientRect();
      const stars = [...node.querySelectorAll<HTMLElement>(".me-sky-star")].map(star => star.getBoundingClientRect());
      if (!portrait || !stars.length || !box.width) return;
      const centre = (rect: DOMRect): Point => [rect.left - box.left + rect.width / 2, rect.top - box.top + rect.height / 2];
      const [x, y] = centre(portrait);
      const start: Point = [x - portrait.width * .433, y + portrait.width * .25];
      const places = stars.map(centre);
      const fall = places[0]![1] - start[1];
      const line: Point[] = [start, [wander[0]!, start[1] + fall * .17], [wander[1]!, start[1] + fall * .66], ...places];
      const last = places[places.length - 1]!;
      // The dock stays put while the page scrolls, so its place is taken as if the page were at the top.
      const hint = document.querySelector<HTMLElement>('[data-featured="true"]')?.getBoundingClientRect();
      const scrolled = node.closest<HTMLElement>(".hint-app-scroll")?.scrollTop ?? 0;
      const end = Math.max(box.height - 4, hint ? hint.top - 26 - (box.top + scrolled) : 0);
      setThread({ width: box.width, height: box.height, line, tail: [last, [last[0] + 10, last[1] + 56], [box.width / 2, end]] });
    };
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(node);
    return () => { window.removeEventListener("resize", measure); observer?.disconnect(); };
  }, [root, wander]);
  return thread;
}

/**
 * Profile on one sky, with nothing boxed: the person drawn as their Sun
 * constellation, their name and birth details, and one thread that runs from
 * the portrait through three stars, each a place that is theirs. The sign is
 * shown by the drawing and the path of the thread, never written out.
 */
export function ProfileSky({ profile, onEdit, sun: calculated, lettersKept, reveal = false }: {
  profile: Profile | null;
  onEdit: () => void;
  /** The Sun sign from a calculated chart, when there is one. */
  sun: ZodiacSign | null;
  lettersKept: number;
  /** Play the arrival once: the constellation, then the thread, then its stars. */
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
  const wander = sun ? THREADS[sun] : UNWRITTEN_THREAD;
  const thread = useThread(root, wander);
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
    <svg className="me-thread" aria-hidden="true" focusable="false" width={thread?.width ?? 0} height={thread?.height ?? 0}>
      {thread && <>
        <polyline className="me-thread-line" points={points(thread.line)} pathLength={1} />
        <polyline className="me-thread-tail" points={points(thread.tail)} />
        {thread.line.slice(1, 3).map(([x, y], index) => <circle key={index} className="me-thread-dot" cx={x} cy={y} r={2.4} />)}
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
      {places.map((item, index) => <li key={item.href} style={{ "--x": `${wander[index + 2]}px`, "--i": index } as CSSProperties}>
        <Link href={item.href} className="me-sky-place">
          <span className="me-sky-star" aria-hidden="true"><svg viewBox="0 0 16 16" focusable="false"><path d={STAR} /></svg></span>
          <span className="me-sky-place-copy">
            <strong>{item.title}<ArrowRight size={16} aria-hidden="true" /></strong>
            <span>{item.detail}</span>
          </span>
        </Link>
      </li>)}
    </ul>
  </section>;
}
