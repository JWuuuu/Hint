// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import { NatalWheel, longitude, touchRegion, wheelLayout } from "./NatalWheel";
import type { NatalChart, PlanetBody } from "@/types/astrology";
vi.mock("@/lib/i18n", () => ({ useLanguage: () => ({ language: "en" }) }));
const fixture = (placements: NatalChart["placements"]): NatalChart => ({
  id: "fixture",
  source: "astrologyapi",
  provider: "astrologyapi",
  mode: "live",
  calculatedAt: "2026-09-10",
  birthProfile: {} as NatalChart["birthProfile"],
  placements,
  houses: [],
  aspects: [],
  elementBalance: {} as NatalChart["elementBalance"],
  modalityBalance: {} as NatalChart["modalityBalance"],
  summary: { headline: "", short: "", strengths: [], watch: [] },
});
describe("calculated wheel geometry", () => {
  it("preserves both sides of the zodiac seam and rejects invalid degrees", () => {
    expect(longitude("aries", 0)).toBe(0);
    expect(longitude("pisces", 29)).toBe(359);
    for (const n of [NaN, Infinity, -1, 30, 360])
      expect(longitude("aries", n)).toBeNull();
    expect(longitude("unknown", 0)).toBeNull();
    expect(longitude("moon", undefined)).toBeNull();
  });
  it("separates a cluster of all 11 labels without moving the calculated points", () => {
    const bodies: PlanetBody[] = [
      "sun",
      "moon",
      "rising",
      "mercury",
      "venus",
      "mars",
      "jupiter",
      "saturn",
      "uranus",
      "neptune",
      "pluto",
    ];
    const chart = fixture(
      bodies.map((body, i) => ({
        body,
        sign: "aries",
        degree: i / 10,
        meaning: "",
      })),
    );
    const layout = wheelLayout(chart);
    expect(layout.labels).toHaveLength(11);
    for (const side of [-1, 1]) {
      const labels = layout.labels
        .filter((p) => p.side === side)
        .sort((a, b) => a.labelY - b.labelY);
      labels.forEach((p, i) => {
        expect(Math.abs(p.labelY)).toBeLessThanOrEqual(113 + 1e-9);
        if (i)
          expect(p.labelY - labels[i - 1].labelY).toBeGreaterThanOrEqual(
            20 - 1e-9,
          );
      });
    }
    expect(layout.points.map((p) => p.longitude)).toEqual(
      bodies.map((_, i) => i / 10),
    );
    expect(layout.points.find((p) => p.body === "rising")!.x).toBeCloseTo(-96);
  });
  it("does not create missing points, houses, or aspects", () => {
    const chart = fixture([
      { body: "sun", sign: "aries", degree: 0, meaning: "" },
      { body: "moon", sign: "cancer", meaning: "" },
    ]);
    expect(wheelLayout(chart).points.map((p) => p.body)).toEqual(["sun"]);
    const { container } = render(<NatalWheel chart={chart} />);
    expect(container.querySelectorAll("[data-body]")).toHaveLength(1);
    expect(container.querySelectorAll(".astro-aspect-line")).toHaveLength(0);
    expect(container.innerHTML).not.toContain("NaN");
  });
  it("offers a keyboard operation and highlights an exact selection", () => {
    const onSelect = vi.fn();
    const chart = fixture([
      {
        body: "sun",
        sign: "pisces",
        degree: 29,
        retrograde: true,
        meaning: "",
      },
    ]);
    render(
      <NatalWheel
        chart={chart}
        selection={{ kind: "body", id: "sun" }}
        onSelect={onSelect}
      />,
    );
    const point = screen.getByRole("button", { name: "Sun" });
    fireEvent.keyDown(point, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith({ kind: "body", id: "sun" });
    expect(point.getAttribute("aria-pressed")).toBe("true");
  });

  it("draws traditional axes only from an Ascendant and a verified quadrant cusp", () => {
    const chart = fixture([{ body: "sun", sign: "aries", degree: 12, meaning: "" }]);
    chart.houses = [{ house: 1, sign: "taurus", degree: 0 }, { house: 10, sign: "aquarius", degree: 12 }];
    chart.calculation = { zodiacSystem: "tropical", requestedHouseSystem: "placidus", houseSystem: "whole_sign", returned: { placements: 1, houses: 2, aspects: 0 } };
    const { container, rerender } = render(<NatalWheel variant="traditional" chart={chart} />);
    expect(container.querySelectorAll(".astro-traditional-house")).toHaveLength(2);
    expect(container.querySelectorAll(".astro-traditional-axis")).toHaveLength(0);

    const verified = {
      ...chart,
      calculation: { ...chart.calculation, houseSystem: "Placidus" },
      placements: [...chart.placements, { body: "rising", sign: "taurus", degree: 6, meaning: "" } as const],
    };
    rerender(<NatalWheel variant="traditional" chart={verified} />);
    expect(container.querySelectorAll(".astro-traditional-axis")).toHaveLength(2);
    expect(screen.getByText("ASC")).toBeTruthy();
    expect(screen.getByText("MC")).toBeTruthy();
  });

  it("keeps real aspect endpoints fixed when nearby glyphs need more space", () => {
    const chart = fixture([{ body: "sun", sign: "aries", degree: 0, meaning: "" }]);
    chart.additionalPlacements = [{ body: "north_node", sign: "aries", degree: 1, meaning: "" }];
    chart.aspects = [
      { from: "sun", to: "north_node", type: "conjunction", meaning: "" },
      { from: "moon", to: "sun", type: "square", meaning: "" },
    ];
    const onSelect = vi.fn();
    const { container } = render(<NatalWheel variant="traditional" chart={chart} onSelect={onSelect} />);
    const [aspect] = container.querySelectorAll(".astro-traditional-aspect");
    expect(container.querySelectorAll(".astro-traditional-aspect")).toHaveLength(1);
    expect(Number(aspect.getAttribute("x1"))).toBeCloseTo(-89);
    expect(Number(aspect.getAttribute("y2"))).toBeCloseTo(Math.sin(Math.PI / 180) * 89);

    const node = screen.getByRole("button", { name: "North Node" });
    expect(Number(node.querySelector("text")?.getAttribute("y"))).toBeGreaterThan(20);
    fireEvent.keyDown(node, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith({ kind: "body", id: "north_node" });
  });
});

describe("traditional wheel touch targets", () => {
  beforeEach(cleanup);
  afterEach(() => vi.restoreAllMocks());
  const drawnAt = (cssWidth: number) => vi.spyOn(SVGElement.prototype, "getBoundingClientRect")
    .mockReturnValue({ width: cssWidth, height: cssWidth } as DOMRect);
  const inside = (polygon: { x: number; y: number }[], x: number, y: number) => polygon.every((a, i) => {
    const b = polygon[(i + 1) % polygon.length];
    return (b.x - a.x) * (y - a.y) - (b.y - a.y) * (x - a.x) >= -1e-9;
  });
  const hitOf = (name: string) => screen.getByRole("button", { name }).querySelector<SVGCircleElement>(".astro-wheel-hit")!;
  const crowded = () => {
    const chart = fixture(["sun", "moon", "mercury"].map((body, i) => ({ body: body as PlanetBody, sign: "aries", degree: i / 10, meaning: "" })));
    chart.placements.push({ body: "rising", sign: "aries", degree: 0.4, meaning: "" });
    return chart;
  };

  it("leaves a touch area whole until a neighbour overlaps it", () => {
    expect(touchRegion([{ x: 0, y: 0, r: 22 }, { x: 44, y: 0, r: 22 }], 0)).toBeNull();
    expect(touchRegion([{ x: 0, y: 0, r: 22 }], 0)).toBeNull();
  });

  it("gives each of two overlapping touch areas the side nearer its own glyph", () => {
    const sites = [{ x: 0, y: 0, r: 22 }, { x: 24, y: 0, r: 22 }, { x: 200, y: 0, r: 22 }];
    const [first, second] = [touchRegion(sites, 0)!, touchRegion(sites, 1)!];
    expect(inside(first, 0, 0) && inside(first, 11.9, 15) && inside(first, -21, 0)).toBe(true);
    expect(inside(first, 12.1, 0)).toBe(false);
    expect(inside(second, 24, 0) && inside(second, 12.1, -15)).toBe(true);
    expect(inside(second, 11.9, 0)).toBe(false);
  });

  it("sizes every touch area in CSS pixels however small or large the wheel is drawn", () => {
    for (const cssWidth of [185, 337, 580]) {
      drawnAt(cssWidth);
      const { unmount } = render(<NatalWheel variant="traditional" chart={crowded()} onSelect={vi.fn()} />);
      for (const name of ["Sun", "Moon", "Mercury", "Ascendant"]) {
        const cssDiameter = Number(hitOf(name).getAttribute("r")) * 2 * cssWidth / 370;
        expect(cssDiameter, `${name} at ${cssWidth}px`).toBeGreaterThanOrEqual(44);
        expect(cssDiameter, `${name} at ${cssWidth}px`).toBeLessThan(46);
      }
      unmount();
    }
  });

  it("shares crowded touch areas without moving glyphs, and keeps them inside the chart", () => {
    drawnAt(337);
    const { container } = render(<NatalWheel variant="traditional" chart={crowded()} onSelect={vi.fn()} />);
    const sun = hitOf("Sun");
    const glyph = screen.getByRole("button", { name: "Sun" }).querySelector("text")!;
    expect(sun.getAttribute("cx")).toBe(glyph.getAttribute("x"));
    expect(sun.getAttribute("cy")).toBe(glyph.getAttribute("y"));
    expect(sun.getAttribute("clip-path")).toMatch(/^url\(#.+\)$/);
    expect(container.querySelector(sun.getAttribute("clip-path")!.slice(4, -1))?.tagName).toBe("clipPath");
    const ascendant = hitOf("Ascendant");
    expect(Number(ascendant.getAttribute("cx")) - Number(ascendant.getAttribute("r"))).toBeGreaterThanOrEqual(-185);
  });

  it("adds no touch areas to a read-only wheel", () => {
    const { container } = render(<NatalWheel variant="traditional" chart={crowded()} />);
    expect(container.querySelectorAll(".astro-wheel-hit")).toHaveLength(0);
    expect(container.querySelectorAll("clipPath")).toHaveLength(0);
  });

  it("still selects a planet from its exact-longitude dot", () => {
    const onSelect = vi.fn();
    const { container } = render(<NatalWheel variant="traditional" chart={crowded()} onSelect={onSelect} />);
    fireEvent.click(container.querySelector('.astro-traditional-anchor-hit[data-body="moon"]')!);
    expect(onSelect).toHaveBeenCalledWith({ kind: "body", id: "moon" });
  });
});
