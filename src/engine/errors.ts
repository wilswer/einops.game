export type EinopsErrorCode =
  | 'syntax'
  | 'rank'
  | 'unknown-axis'
  | 'missing-axis'
  | 'duplicate-axis'
  | 'size'
  | 'unsupported'
  | 'too-big';

export class EinopsError extends Error {
  constructor(
    readonly code: EinopsErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'EinopsError';
  }
}
