export class RevisionConflictError<T> extends Error {
  readonly entityType: string;
  readonly entityId: string;
  readonly expectedRevision: number;
  readonly serverRecord: T | null;

  constructor(params: {
    entityType: string;
    entityId: string;
    expectedRevision: number;
    serverRecord: T | null;
  }) {
    super(
      `This ${params.entityType} was updated elsewhere (expected revision ${params.expectedRevision}). Please review before saving.`,
    );
    this.name = 'RevisionConflictError';
    this.entityType = params.entityType;
    this.entityId = params.entityId;
    this.expectedRevision = params.expectedRevision;
    this.serverRecord = params.serverRecord;
  }
}

export function isRevisionConflictError<T = unknown>(
  error: unknown,
): error is RevisionConflictError<T> {
  return error instanceof RevisionConflictError;
}
