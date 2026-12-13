/** Offline launch is independent of audio, imported scores, and cloud availability. */
export function interpretOfflineLaunch(input:{activeBuildMatches:boolean;allRequiredFilesPresent:boolean}):{state:'ready'|'not-ready'}{
 return {state:input.activeBuildMatches&&input.allRequiredFilesPresent?'ready':'not-ready'};
}
