#!/usr/bin/env node
import {jsonLine} from './mcp.mjs'
import {once} from 'node:events'
const MAX=131072
let line='',large=false
process.stdin.setEncoding('utf8')
async function send() {
  const reply=large?{jsonrpc:'2.0',id:null,error:{code:-32600,message:'Frame too large'}}:jsonLine(line)
  line='';large=false
  if(reply && !process.stdout.write(JSON.stringify(reply)+'\n')) await once(process.stdout,'drain')
}
for await(const chunk of process.stdin) {
  let i=0
  for(;;) {
    const j=chunk.indexOf('\n',i)
    const part=chunk.slice(i,j<0?undefined:j)
    if(line.length+part.length>MAX)large=true
    if(!large)line+=part
    if(j<0)break
    await send()
    i=j+1
  }
}
if(line||large)await send()
