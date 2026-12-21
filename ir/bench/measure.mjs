import {tasks} from '../examples/tasks.mjs'
import {packet,compact,transpile,TARGETS} from '../src/index.mjs'
import {TOOL,GUIDE,handle} from '../src/mcp.mjs'
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const js=JSON.stringify
const inputs={guide:GUIDE,schema:js(TOOL),skill:readFileSync(new URL('../agent/skills/vipromt/SKILL.md',import.meta.url),'utf8')}
for(const [name,ir,params,expr] of tasks){
  const wire=compact(ir)
  const request={jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'vipromt',arguments:{ir:wire}}}
  const texts={ir:wire,lambda:'lambda '+params+':'+expr,expression:expr,
    fn:'def f('+params+'):return '+expr,args:js({ir:wire}),rpcRequest:js(request),rpcReply:js(handle(request))}
  for(const target of TARGETS)texts['emit_'+target]=transpile(wire,target)
  for(const [key,value] of Object.entries(texts))inputs[name+'.'+key]=value
}
const batch=packet(tasks.map(t=>t[1]))
const batchCall={jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'vipromt',arguments:{ir:batch}}}
inputs.batch=batch
inputs.batchPy=tasks.map(([,,params,expr])=>'lambda '+params+':'+expr).join('\n')
inputs.batchExpr=tasks.map(([,,,expr])=>expr).join('\n')
inputs.batchArgs=js({ir:batch})
inputs.batchRequest=js(batchCall)
inputs.batchReply=js(handle(batchCall))
const r=spawnSync(process.env.VIPROMT_PYTHON||'python3',
  [fileURLToPath(new URL('./tokens.py',import.meta.url)),...process.argv.slice(2)],
  {input:js(inputs),encoding:'utf8'})
if(r.status!==0)throw Error(r.stderr||r.error?.message)
const counts=JSON.parse(r.stdout)
const result={}
for(const [name,c] of Object.entries(counts)) {
  const rows=tasks.map(([id])=>Object.fromEntries([['task',id],...Object.entries(c)
    .filter(([k])=>k.startsWith(id+'.')).map(([k,n])=>[k.split('.')[1],n])]))
  const sum=Object.fromEntries(Object.keys(rows[0]).slice(1).map(k=>[k,rows.reduce((a,v)=>a+v[k],0)]))
  const pct=(base,cost)=>Number((100*(1-cost/base)).toFixed(2))
  const diff=sum.lambda-sum.ir
  result[name]={batch:{ir:c.batch,lambda:c.batchPy,expression:c.batchExpr,args:c.batchArgs,
    request:c.batchRequest,reply:c.batchReply,withSchema:c.batchRequest+c.batchReply+c.schema,
    irVsLambdaPercent:pct(c.batchPy,c.batch),
    firstCallVsLambdaPercent:pct(c.batchPy,c.batchRequest+c.batchReply+c.schema),
    warmCallVsLambdaPercent:pct(c.batchPy,c.batchRequest+c.batchReply),
    firstProfitableBatchCount: c.batchPy>c.batchRequest+c.batchReply ? Math.floor(c.schema/(c.batchPy-c.batchRequest-c.batchReply))+1:null},
    tasks:tasks.length,guide:c.guide,toolSchemaIncludingGuide:c.schema,localSkill:c.skill,
    sum,vsLambdaPercent:pct(sum.lambda,sum.ir),vsExprPercent:pct(sum.expression,sum.ir),
    payloadWins:rows.filter(r=>r.ir<r.lambda).length,
    withGuideVsLambdaPercent:pct(sum.lambda,sum.ir+c.guide),
    withToolSchemaVsLambdaPercent:pct(sum.lambda,sum.ir+c.schema),
    rpcRoundTrip:sum.rpcRequest+sum.rpcReply,
    estimatedBreakEvenTasksGuide:diff>0?Math.floor(c.guide*tasks.length/diff)+1:null,rows}
}
console.log(JSON.stringify(result,null,2))
