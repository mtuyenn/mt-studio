/** Esbuild emits double-quoted string literals. Bind only the assigned
 * asset, whose bytes are tracked by the timeline, to the active API. */
export function replaceAssignedSourceLiteral(code:string,media:string|undefined,replacement:string){
 if(!media||!/^\/media\/(uploads|templates)\/[\w.-]+$/.test(media))return code;
 return code.replaceAll(JSON.stringify(media),JSON.stringify(replacement));
}
