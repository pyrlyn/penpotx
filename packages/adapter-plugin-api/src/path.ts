import type { Path } from "@penpot/plugin-types";

type Command = Path["commands"][number];

const LETTERS: Record<string, string> = {
  "move-to": "M",
  "close-path": "Z",
  "line-to": "L",
  "line-to-horizontal": "H",
  "line-to-vertical": "V",
  "curve-to": "C",
  "smooth-curve-to": "S",
  "quadratic-bezier-curve-to": "Q",
  "smooth-quadratic-bezier-curve-to": "T",
  "elliptical-arc": "A",
};

/** Four decimals are well below a pixel and remove binary noise such as 12.000000000000002. */
const text = (value: number): string => String(Number(value.toFixed(4)) + 0);

/** Penpot gives absolute commands in page coordinates; the IR wants them relative to the node. */
export function pathData(commands: readonly Command[], origin: { x: number; y: number }): string {
  return commands
    .map(({ command, params = {} }) => {
      const x = (value = 0): string => text(value - origin.x);
      const y = (value = 0): string => text(value - origin.y);
      const end = [x(params.x), y(params.y)];
      const letter = LETTERS[command] ?? command;
      switch (letter) {
        case "M":
        case "L":
        case "T":
          return [letter, ...end].join(" ");
        case "H":
          return `H ${x(params.x)}`;
        case "V":
          return `V ${y(params.y)}`;
        case "C":
          return ["C", x(params.c1x), y(params.c1y), x(params.c2x), y(params.c2y), ...end].join(
            " ",
          );
        case "S":
          return ["S", x(params.c2x), y(params.c2y), ...end].join(" ");
        case "Q":
          return ["Q", x(params.c1x), y(params.c1y), ...end].join(" ");
        case "A":
          return [
            "A",
            text(params.rx ?? 0),
            text(params.ry ?? 0),
            text(params.xAxisRotation ?? 0),
            params.largeArcFlag ? "1" : "0",
            params.sweepFlag ? "1" : "0",
            ...end,
          ].join(" ");
        case "Z":
          return "Z";
        default:
          throw new Error(`Unknown path command ${command}`);
      }
    })
    .join(" ");
}
