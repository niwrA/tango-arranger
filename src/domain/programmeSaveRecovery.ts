export type ProgrammeSaveEvidence = 'stale-revision'|'unacknowledged';

/** Do not discard the local draft or manufacture a new operation after an
 * uncertain result. Only a definitive stale-revision refusal permits starting
 * a recovery action; replacing the draft still needs explicit user intent. */
export function programmeSaveRecovery(evidence:ProgrammeSaveEvidence){
 return evidence==='stale-revision'
  ? {next:'review-or-save-copy' as const,retrySameOperation:false}
  : {next:'retry-same-operation' as const,retrySameOperation:true};
}
