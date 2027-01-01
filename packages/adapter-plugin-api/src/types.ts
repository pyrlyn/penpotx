import type { irDocument } from "@penpotx/ir";
import type { z } from "zod";

/** The bytes of one entry of `ir.assets`, which has its media type and size. */
export type DesignAsset = { id: string; bytes: Uint8Array };

/** Something the design has and the IR document does not, or only approximately. */
export type DesignWarning = { node: string; property: string; message: string };

export type Design = {
  /** Not validated yet: the receiver runs it through `parseDesignMessage`. */
  ir: z.input<typeof irDocument>;
  assets: DesignAsset[];
  warnings: DesignWarning[];
};

/** Plugin code → UI. */
export type DesignMessage = { type: "design"; design: Design };
