import type { Blur, Fill, Gradient, ImageData, Shadow, Stroke } from "@penpot/plugin-types";
import { bounded, capped, coordinate, known, length, unit } from "./reader.ts";
import type { Node, Reader, Warn } from "./reader.ts";

type Paint = NonNullable<Node["fills"]>[number];
type IrStroke = NonNullable<Node["strokes"]>[number];
type Effect = NonNullable<Node["effects"]>[number];

const MAX_STYLES = 16;
const MAX_STOPS = 32;
const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml"] as const;

export type Scope = { reader: Reader; id: string; name: string; warn: Warn };

function color(value: string | undefined, property: string, warn: Warn): string | undefined {
  if (value !== undefined && /^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  if (value !== undefined && /^#[0-9a-f]{3}$/i.test(value)) {
    return value.replace(/[0-9a-f]/gi, "$&$&").toLowerCase();
  }
  warn(property, `The colour ${String(value)} is not #rrggbb and is left out`);
  return undefined;
}

function gradient(
  value: Gradient,
  opacity: number,
  property: string,
  warn: Warn,
): Paint | undefined {
  const stops = capped(value.stops, MAX_STOPS, property, warn).flatMap((stop) => {
    const stopColor = color(stop.color, property, warn);
    return stopColor === undefined
      ? []
      : [
          {
            color: stopColor,
            opacity: bounded(stop.opacity, unit, property, warn),
            offset: bounded(stop.offset, { ...unit, fallback: 0 }, property, warn),
          },
        ];
  });
  if (stops.length < 2) {
    warn(property, "A gradient with fewer than two stops is left out");
    return undefined;
  }
  const line = {
    start: {
      x: bounded(value.startX, coordinate, property, warn),
      y: bounded(value.startY, coordinate, property, warn),
    },
    end: {
      x: bounded(value.endX, coordinate, property, warn),
      y: bounded(value.endY, coordinate, property, warn),
    },
    stops,
    opacity,
  };
  return value.type === "radial"
    ? {
        type: "radial-gradient",
        ...line,
        width: bounded(value.width, { ...length, fallback: 1 }, property, warn),
      }
    : { type: "linear-gradient", ...line };
}

/** Records the image's own bytes, not a render of the shape, and returns the asset id. */
function imageAsset(image: ImageData, property: string, scope: Scope): string | undefined {
  // The API may leave the media type out; PNG is the safe guess for an image Penpot can show.
  const mediaType = known(image.mtype ?? "image/png", IMAGE_TYPES, property, scope.warn);
  if (mediaType === undefined) return undefined;
  if (!scope.reader.assets.has(image.id)) {
    scope.reader.assets.set(image.id, {
      id: image.id,
      mediaType,
      width: bounded(image.width, length, property, scope.warn),
      height: bounded(image.height, length, property, scope.warn),
      owner: scope.name,
      load: () => image.data(),
    });
  }
  return image.id;
}

type PaintSource = {
  color: string | undefined;
  opacity: number | undefined;
  gradient: Gradient | undefined;
  image: ImageData | undefined;
};

function paint(source: PaintSource, property: string, scope: Scope): Paint | undefined {
  const opacity = bounded(source.opacity, unit, property, scope.warn);
  if (source.image) {
    const asset = imageAsset(source.image, property, scope);
    if (asset === undefined) return undefined;
    const keepAspectRatio = source.image.keepAspectRatio ?? true;
    return { type: "image", asset, opacity, keepAspectRatio };
  }
  if (source.gradient) return gradient(source.gradient, opacity, property, scope.warn);
  const solid = color(source.color, property, scope.warn);
  return solid === undefined ? undefined : { type: "solid", color: solid, opacity };
}

export function readFills(fills: Fill[] | "mixed", property: string, scope: Scope): Paint[] {
  if (fills === "mixed") {
    scope.warn(property, "Mixed fills are left out");
    return [];
  }
  return capped(fills ?? [], MAX_STYLES, property, scope.warn).flatMap(
    (fill) =>
      paint(
        {
          color: fill.fillColor,
          opacity: fill.fillOpacity,
          gradient: fill.fillColorGradient,
          image: fill.fillImage,
        },
        property,
        scope,
      ) ?? [],
  );
}

function strokeWidth(stroke: Stroke, warn: Warn): number {
  const width = bounded(stroke.strokeWidth, { ...length, fallback: 1 }, "strokes", warn);
  if (stroke.strokeWidthType !== "multiple") return width;
  const sides = [
    stroke.strokeWidthTop,
    stroke.strokeWidthRight,
    stroke.strokeWidthBottom,
    stroke.strokeWidthLeft,
  ].map((side) => bounded(side, { ...length, fallback: width }, "strokes", warn));
  const widest = Math.max(...sides);
  if (sides.some((side) => side !== widest)) {
    warn("strokes", "Widths per side are not supported; the widest side is used");
  }
  return widest;
}

export function readStrokes(strokes: Stroke[], scope: Scope): IrStroke[] {
  const visible = (strokes ?? []).filter((stroke) => stroke.strokeStyle !== "none");
  return capped(visible, MAX_STYLES, "strokes", scope.warn).flatMap((stroke) => {
    const strokePaint = paint(
      {
        color: stroke.strokeColor,
        opacity: stroke.strokeOpacity,
        gradient: stroke.strokeColorGradient,
        image: stroke.strokeImage,
      },
      "strokes",
      scope,
    );
    if (strokePaint === undefined) return [];
    if (stroke.strokeCapStart || stroke.strokeCapEnd) {
      scope.warn("strokes", "Stroke caps and arrows are not supported");
    }
    const { warn } = scope;
    const style = known(stroke.strokeStyle, ["solid", "dotted", "dashed"], "strokes", warn);
    return [
      {
        paint: strokePaint,
        width: strokeWidth(stroke, warn),
        // Penpot draws a stroke without a stored alignment on the centre line.
        alignment: stroke.strokeAlignment ?? "center",
        ...(style ? { style } : {}),
      },
    ];
  });
}

/** Hidden shadows and blurs have no effect on the design and are not part of the IR. */
export function readEffects(
  source: { shadows: Shadow[]; blur?: Blur | undefined; backgroundBlur?: Blur | undefined },
  { warn }: Scope,
): Effect[] {
  const effects: Effect[] = (source.shadows ?? [])
    .filter((shadow) => !shadow.hidden)
    .flatMap((shadow) => {
      const shadowColor = color(shadow.color?.color, "shadows", warn);
      if (shadowColor === undefined) return [];
      return [
        {
          type: shadow.style ?? "drop-shadow",
          offsetX: bounded(shadow.offsetX, coordinate, "shadows", warn),
          offsetY: bounded(shadow.offsetY, coordinate, "shadows", warn),
          blur: bounded(shadow.blur, length, "shadows", warn),
          spread: bounded(shadow.spread, coordinate, "shadows", warn),
          color: shadowColor,
          opacity: bounded(shadow.color?.opacity, unit, "shadows", warn),
        },
      ];
    });
  for (const [type, blur] of [
    ["layer-blur", source.blur],
    ["background-blur", source.backgroundBlur],
  ] as const) {
    if (blur && !blur.hidden) {
      effects.push({ type, radius: bounded(blur.value, length, type, warn) });
    }
  }
  return capped(effects, MAX_STYLES, "effects", warn);
}
