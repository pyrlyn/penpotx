/** `#rrggbb`, with the opacity as a fourth byte when there is some. */
export function color(rgb: string, opacity: number): string {
  const alpha = Math.round(opacity * 255);
  return rgb.toLowerCase() + (alpha === 255 ? "" : alpha.toString(16).padStart(2, "0"));
}

/** The colour of a token as `color` writes it. Undefined for a notation that is not hex. */
export function hex(text: string): string | undefined {
  const digits = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(text.trim())?.[1];
  if (digits === undefined) return undefined;
  const full = digits.length < 6 ? digits.replace(/./g, "$&$&") : digits;
  return color(`#${full.slice(0, 6)}`, Number.parseInt(full.slice(6) || "ff", 16) / 255);
}
