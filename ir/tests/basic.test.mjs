import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {compact, inspect, packet, unpack, choosePayload, sample, compileCheck, transpile, packTrits, unpackTrits, TARGETS, IRError} from '../src/index.mjs'
import {handle} from '../src/mcp.mjs'
import {contractHash, sigil} from '../integrations/sigil.mjs'
import {annotated} from '../integrations/vicore.mjs'
import {tasks} from '../examples/tasks.mjs'

test('examples and independent Python baselines',()=>{
  for(const [name,ir,params,expr,args,expected] of tasks) {
    assert.equal(sample(ir,args),expected,name)
    assert.equal(compact(ir),ir)
    const py=spawnSync(process.env.VIPROMT_PYTHON||'python3',['-I','-S','-c',
      'f=lambda '+params+':'+expr+'\nprint(f(*'+JSON.stringify(args)+'))'],{encoding:'utf8'})
    assert.equal(py.status,0,py.stderr)
    assert.equal(py.stdout.trim(),String(expected),name)
  }
})
test('wire, signature, CSE and checked code generation',()=>{
  assert.equal(compact('1: (0001) x + # a note\n (-0) +'),'1:1x+0+')
  assert.deepEqual(inspect('1:0|svu*+'),{wire:'1:0|svu*+',args:['a','b'],ops:2,peak:3,nodes:6})
  assert.equal(inspect('1:xx*xx*+').nodes,3)
  assert.equal(sample('1:xyr-',[5,3]),-2)
  for(const t of TARGETS) {
    const src=transpile('1:x # print_untrusted',t)
    assert.ok(src.length && !src.includes('untrusted'))
    assert.ok(transpile('1:x'+'d*'.repeat(150),t).length<24000)
  }
  assert.throws(()=>transpile('1:x','shell'),IRError)
})
test('reject malformed, unbounded and foreign syntax',()=>{
  for(const s of ['1:','1:+','2:xy+','1:(2147483648)','1:(-2147483649)','1:()','1:1.0',
    '1:xy','1:s','1:n','1:u','1:0|v|v','1:0||s','1:0|sv+|s|x','1:eval(1)','1:x;','1:r','1:xd?',
    '1:x'+'d'.repeat(32),'1:x'+'t'.repeat(193),'1:'+'x'.repeat(511),'#'.repeat(4097),null,{},42])
    assert.throws(()=>compact(s),IRError,String(s))
  for(const args of [[2**31],[1.5],[false],[null],['0'],[1,2],[],{},[NaN]])assert.throws(()=>sample('1:x',args),IRError)
  const dot=compileCheck('1:0|svu*+')
  for(const args of [[[],[1]],[[0],[null]],[[],{}],[],[Array(4097).fill(0),[]]])
    assert.throws(()=>dot(args),IRError)
  assert.throws(()=>sample('1:0|sv'+'t'.repeat(64)+'+',[Array(4096).fill(1)]),/work/)
})
test('signed semantics and empty reductions',()=>{
  const min=-2147483648
  for(const [s,a,r] of [['xy+', [2147483647,1],min],['xA',[min],min],['xy*',[min,2],0],['xy/',[min,-1],min],
    ['xy/',[-8,3],-2],['xy%',[-8,3],-2],['xy/',[4,0],0],['xy%',[4,0],0],['xy%',[min,-1],0],
    ['xy^',[-1,1],-2],['xyz?',[-1,7,8],7],['xyz?',[0,7,8],8],['0|sv+|sn/',[[]],0],['x|svi*+',[7,[]],7]])
    assert.equal(sample('1:'+s,a),r,s)
})
test('five trits per byte, all lengths, invalid tail and range',()=>{
  for(let n=0;n<=250;n++){
    const xs=Int8Array.from({length:n},(_,i)=>(i+n)%3-1)
    const p=packTrits(xs)
    assert.equal(p.data.length,Math.ceil(n/5))
    assert.deepEqual(unpackTrits(p),xs)
  }
  for(let i=0;i<243;i++)assert.equal(packTrits(unpackTrits({count:5,data:Uint8Array.of(i)})).data[0],i)
  assert.throws(()=>packTrits([2]),IRError)
  assert.throws(()=>unpackTrits({count:3,data:Uint8Array.of(27)}),IRError)
  assert.throws(()=>unpackTrits({count:5,data:Uint8Array.of(243)}),IRError)
})
test('Sigil 64-bit compiler contract fixture, arithmetic subset',()=>{
  assert.equal(contractHash(['a','b'],8),'506d7b8d')
  assert.match(sigil('1:xy+'),/HASH d58b10a3[\s\S]*IADD q0 q1 4/)
  for(const s of ['1:0|sv+','1:xy/','1:xt'])assert.throws(()=>sigil(s),/sigil-subset/)
})
test('reject unpinned converters before loading',()=>{
  assert.throws(()=>annotated('1:x','x',new URL('./basic.test.mjs',import.meta.url)),/SHA-256/)
})
test('ViCore preserves raw input and ambiguity',{skip:!process.env.VIPROMT_CONVERTER},()=>{
  const file=process.env.VIPROMT_CONVERTER
  const raw='Tiếng Việt 😀'
  assert.equal(annotated('1:xt',raw,file).annotation.raw,raw)
  for(const key of ['ed','es','od','of','os']){
    const a=annotated('1:xt',key,file,'cvss').annotation
    assert.equal(a.lossless,false)
    assert.equal(a.reverse_candidates[0].status,'ambiguous')
  }
})
test('MCP discover/list, short result, error handling and stdio framing',()=>{
  const rpc=(method,params={})=>({jsonrpc:'2.0',method,id:7,params})
  const call=args=>rpc('tools/call',{name:'vipromt',arguments:args})
  assert.deepEqual(handle(rpc('server/discover')).result.supportedVersions,['2026-07-28'])
  assert.equal(handle(rpc('tools/list')).result.tools.length,1)
  assert.equal(handle(call({ir:'1: x'})).result.content[0].text,'1:x')
  assert.equal(handle(call({ir:'1:xy+',args:[2,3]})).result.content[0].text,'5')
  assert.match(handle(call({ir:'1:xt',to:'rs'})).result.content[0].text,/pub fn f/)
  for(const a of [{ir:'1:z',args:[]},{ir:'1:x',to:'x'},{ir:'1:x',cmd:'echo'},{ir:'1:x',to:'py',args:[2]}])
    assert.equal(handle(call(a)).result.isError,true)
  assert.equal(handle(rpc('shell')).error.code,-32601)
  assert.equal(handle(null).error.code,-32600)
  const frames=[rpc('initialize',{protocolVersion:'2025-06-18'}),{jsonrpc:'2.0',method:'notifications/initialized'},call({ir:'1:xt',args:[9]})]
  const proc=spawnSync(process.execPath,['src/stdio.mjs'],{encoding:'utf8',input:'{bad\n'+'x'.repeat(140000)+'\n'+frames.map(x=>JSON.stringify(x)).join('\n')+'\n'})
  assert.equal(proc.status,0,proc.stderr)
  const replies=proc.stdout.trim().split('\n').map(JSON.parse)
  assert.equal(replies.length,4)
  assert.equal(replies[0].error.code,-32700)
  assert.equal(replies[1].error.code,-32600)
  assert.equal(replies[2].result.protocolVersion,'2025-06-18')
  assert.equal(replies[3].result.content[0].text,'1')
})
test('portable agent package and guide',()=>{
  const meta=JSON.parse(readFileSync('agent/plugin.json','utf8'))
  assert.equal(meta.name,'vipromt')
  assert.match(readFileSync('agent/skills/vipromt/SKILL.md','utf8'),/^---\nname: vipromt\ndescription: .+\n---/)
})
test('batch validation, rejection and caller-supplied token budget',()=>{
  const items=tasks.map(t=>t[1]),ir=packet(items)
  assert.deepEqual(unpack(ir),items)
  assert.throws(()=>packet(Array(65).fill('1:x')),IRError)
  assert.throws(()=>unpack('1:x;y+'),/item1-underflow/)
  assert.throws(()=>unpack('1:x;'),IRError)
  const check=args=>handle({jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'vipromt',arguments:args}}).result
  assert.equal(check({ir}).content[0].text,'ok 24')
  assert.equal(check({ir,to:'py'}).isError,true)
  assert.equal(check({ir:'1:xt;xy+'}).content[0].text,'ok 2')
  const count=x=>x===ir?168:331
  assert.equal(choosePayload(items,'base',count).format,'vipromt')
  assert.equal(choosePayload(items,'base',count,163).format,'fallback')
  assert.throws(()=>choosePayload(items,'base',count,-1),IRError)
})
