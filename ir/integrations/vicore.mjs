// Optional local sidecar. The converter is supplied by its owner, never sent to MCP.
import core from '../vendor/vicore/src/index.cjs'
import { compact } from '../src/core.mjs'
export function annotated(source,text,converter,mode='cqn') {
  const ir=compact(source)
  const api=core.loadCore(converter)
  return {ir,annotation:api.convert(text,mode)}
}
