import type { IrPaint } from "@penpotx/ir";
import { color } from "./color.ts";
import type { Scope } from "./scope.ts";
import { number, px } from "./syntax.ts";

type Gradient = Extract<IrPaint, { type: "linear-gradient" | "radial-gradient" }>;
type Stop = Gradient["stops"][number];
export type Size = { width: number; height: number };

const percent = (value: number): string => `${number(value * 100)}%`;

const printStops = (stops: Stop[], opacity: number): string =>
  stops
    .map((stop) => `${color(stop.color, stop.opacity * opacity)} ${percent(stop.offset)}`)
    .join(", ");

const lastColor = ({ stops, opacity }: Gradient): string => {
  const last = stops.toSorted((a, b) => a.offset - b.offset).at(-1)!;
  return color(last.color, last.opacity * opacity);
};

/** The colour of a gradient at `offset`. The stops are sorted. */
function colorAt(stops: Stop[], offset: number): Stop {
  const after = stops.findIndex((stop) => stop.offset >= offset);
  if (after <= 0) return { ...stops.at(after)!, offset };
  const [from, to] = [stops[after - 1]!, stops[after]!];
  const ratio = (offset - from.offset) / (to.offset - from.offset);
  const mix = (a: number, b: number) => a + (b - a) * ratio;
  const channel = (at: number) => {
    const read = (stop: Stop) => Number.parseInt(stop.color.slice(at, at + 2), 16);
    return Math.round(mix(read(from), read(to)))
      .toString(16)
      .padStart(2, "0");
  };
  return {
    color: `#${channel(1)}${channel(3)}${channel(5)}`,
    opacity: mix(from.opacity, to.opacity),
    offset,
  };
}

/** Slint reads no stop outside 0 % to 100 %, so the gradient is cut there. */
function cut(stops: Stop[]): Stop[] {
  const sorted = stops.toSorted((a, b) => a.offset - b.offset);
  const inside = sorted.filter(({ offset }) => offset >= 0 && offset <= 1);
  return [
    ...(sorted[0]!.offset < 0 ? [colorAt(sorted, 0)] : []),
    ...inside,
    ...(sorted.at(-1)!.offset > 1 ? [colorAt(sorted, 1)] : []),
  ];
}

/**
 * Penpot places a gradient in the unit square and stretches it with the box, like SVG. Slint uses
 * an angle and a line through the middle of the box, like CSS. Every stretched gradient has such
 * an angle; only the offsets of the stops have to be moved.
 */
function linear(paint: Extract<Gradient, { type: "linear-gradient" }>, size: Size): string {
  const { start, end, opacity } = paint;
  const [dx, dy] = [end.x - start.x, end.y - start.y];
  const square = dx * dx + dy * dy;
  if (square === 0 || size.width === 0 || size.height === 0) return lastColor(paint);
  // How fast the offset grows per pixel, and the offset in the middle of the box.
  const [gx, gy] = [dx / square / size.width, dy / square / size.height];
  const speed = Math.hypot(gx, gy);
  const middle = ((0.5 - start.x) * dx + (0.5 - start.y) * dy) / square;
  const line = (Math.abs(gx) * size.width + Math.abs(gy) * size.height) / speed;
  const stops = paint.stops.map((stop) => ({
    ...stop,
    offset: 0.5 + (stop.offset - middle) / (speed * line),
  }));
  const angle = (Math.atan2(gx, -gy) * 180) / Math.PI;
  return `@linear-gradient(${number((angle + 360) % 360)}deg, ${printStops(cut(stops), opacity)})`;
}

function radial(
  paint: Extract<Gradient, { type: "radial-gradient" }>,
  size: Size,
  lossy: (message: string) => void,
): string {
  const { start, end, width } = paint;
  const [dx, dy] = [end.x - start.x, end.y - start.y];
  const radius = Math.hypot(dx * size.width, dy * size.height);
  const other = width * Math.hypot(dy * size.width, dx * size.height);
  if (radius < 0.001) return lastColor(paint);
  if (Math.abs(radius - other) > radius / 100) {
    lossy("An elliptical gradient becomes a circle");
  }
  const center = `${px(start.x * size.width)} ${px(start.y * size.height)}`;
  const stops = printStops(cut(paint.stops), paint.opacity);
  return `@radial-gradient(circle ${px(radius)} at ${center}, ${stops})`;
}

interface Target {
  node: string;
  property: string;
  /** The token that the node applies to the paint. */
  token: string | undefined;
  scope: Scope;
}

/** A brush for a paint that is no image. `solid` writes the colour, so that it can be a token. */
export function brush(
  paint: Exclude<IrPaint, { type: "image" }>,
  size: Size,
  target: Target,
  solid: (paint: { color: string; opacity: number }) => string,
): string {
  if (paint.type === "solid") return solid(paint);
  if (target.token !== undefined) {
    const message = `Token ${target.token} is a colour and the layer has a gradient; the gradient is used`;
    target.scope.warn(target.node, target.property, message);
  }
  if (paint.type === "linear-gradient") return linear(paint, size);
  return radial(paint, size, (message) => target.scope.warn(target.node, target.property, message));
}
