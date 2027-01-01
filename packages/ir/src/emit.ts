/** Something the design has and the emitted code does not, or only approximately. */
export type EmitWarning = { node: string; property: string; message: string };

/** A file with generated code, or one that takes the bytes of the asset with this id. */
export type EmittedFile = { path: string; text: string } | { path: string; asset: string };

/** What every emitter returns. Paths are relative and use `/`. */
export type EmitResult = { files: EmittedFile[]; warnings: EmitWarning[] };
