// Produce a self-contained ESM Worker with the exact same code as stdio.
import {readFileSync,writeFileSync} from 'node:fs'
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8').replace(/^import .*$/gm,'')
const src=['../src/core.mjs','../src/emit.mjs','../src/mcp.mjs','worker.mjs'].map(read).join('\n')
if(!process.argv[2])throw Error('Expected Worker output path')
writeFileSync(process.argv[2],src)
