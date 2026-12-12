export const ROOM_BACKGROUNDS = [
  {
    id: "stars",
    label: "Star Field",
    description: "Dark, celestial, focused.",
    glow: "rgba(171,151,255,0.42)",
  },
  {
    id: "dawn",
    label: "Soft Dawn",
    description: "Bright, calm, easier to read.",
    glow: "rgba(236,198,129,0.48)",
  },
  {
    id: "sea",
    label: "Deep Sea",
    description: "Moody teal with a dreamier edge.",
    glow: "rgba(83,194,194,0.38)",
  },
  {
    id: "moon",
    label: "Moonstone",
    description: "Silver rings in a cool blue sky.",
    glow: "rgba(144,178,241,0.42)",
  },
  {
    id: "jade",
    label: "Jade Grove",
    description: "Layers of green mist and pale sunlight.",
    glow: "rgba(127,198,132,0.36)",
  },
  {
    id: "silk",
    label: "Rose Silk",
    description: "Soft folds of rose and plum.",
    glow: "rgba(228,145,176,0.36)",
  },
  {
    id: "eclipse",
    label: "Eclipse",
    description: "A gold halo on a quiet charcoal sky.",
    glow: "rgba(214,177,111,0.36)",
  },
  {
    id: "aurora",
    label: "Aurora",
    description: "Northern lights in mint and violet.",
    glow: "rgba(119,206,195,0.42)",
  },
  {
    id: "dunes",
    label: "Sand Dunes",
    description: "Amber dunes under a soft sun.",
    glow: "rgba(213,159,85,0.38)",
  },
  { id: "wisteria", label: "Wisteria", description: "Trailing lilac flowers in the twilight.", glow: "rgba(182,149,232,0.40)" },
  { id: "lotus", label: "Lotus Pond", description: "Lotus petals above quiet ripples.", glow: "rgba(109,183,155,0.40)" },
] as const;

export type RoomBackgroundId = (typeof ROOM_BACKGROUNDS)[number]["id"];

// Keep the original artwork in History. Only migrate the preference for a new draw.
export function preferredRoomBackground(value: unknown): RoomBackgroundId {
  if (value === "dawn") return "dunes";
  if (value === "moon") return "eclipse";
  if (value === "jade") return "sea";
  return roomBackgroundId(value);
}

// A new design must have an explicit access rule before it can ship.
const backgroundAccess = {
  stars: "free",
  dawn: "archive",
  sea: "free",
  moon: "archive",
  jade: "archive",
  silk: "free",
  eclipse: "free",
  aurora: "free",
  dunes: "free",
  wisteria: "nightGarden",
  lotus: "nightGarden",
} as const satisfies Record<RoomBackgroundId, "free" | "nightGarden" | "archive">;

export function canUseRoomBackground(id: unknown, ownsGarden: boolean) {
  if (!isRoomBackgroundId(id)) return false;
  const access = backgroundAccess[id];
  return access === "free" || (access === "nightGarden" && ownsGarden === true);
}

export const BACKGROUND_STYLES = ROOM_BACKGROUNDS.filter(({ id }) => canUseRoomBackground(id, false));
export const GARDEN_STYLES = ROOM_BACKGROUNDS.filter(({ id }) => backgroundAccess[id] === "nightGarden");
const unlockedStyles = ROOM_BACKGROUNDS.filter(({ id }) => canUseRoomBackground(id, true));

export function selectableBackgrounds(ownsGarden: boolean) {
  return ownsGarden === true ? unlockedStyles : BACKGROUND_STYLES;
}

export function isRoomBackgroundId(value: unknown): value is RoomBackgroundId {
  return ROOM_BACKGROUNDS.some((background) => background.id === value);
}

export function roomBackgroundId(value: unknown): RoomBackgroundId {
  return isRoomBackgroundId(value) ? value : "stars";
}
