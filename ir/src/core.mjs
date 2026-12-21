// ViPromt wire v1. A bounded, pure expression DAG, lowered once per stage.
export const VERSION = '0.1.0'
export const LIMITS = Object.freeze({source:4096, wire:512, ops:192, stack:32, samples:4096, work:131072})
const VARS = 'xyzw'
const OPS = {
  '+':(a,b)=>(a+b)|0, '-':(a,b)=>(a-b)|0, '*':(a,b)=>Math.imul(a,b),
  '/':(a,b)=>b?(a/b)|0:0, '%':(a,b)=>b?(a%b)|0:0, '~':a=>(-a)|0,
  '<':(a,b)=>+(a<b), '>':(a,b)=>+(a>b), '=':(a,b)=>+(a===b),
  '!':a=>+!a, '?':(a,b,c)=>a?b:c, m:(a,b)=>Math.min(a,b), M:(a,b)=>Math.max(a,b),
  t:a=>Math.sign(a)|0, A:a=>Math.abs(a)|0, '&':(a,b)=>a&b, '^':(a,b)=>a^b
}
export class IRError extends Error {
  constructor(code, at) {super(code+(at===undefined?'':'@'+at)); this.name='IRError'; this.code=code; this.at=at}
}
function check(condition, code, at) { if (!condition) throw new IRError(code,at) }
function validInt(v) {return Number.isInteger(v) && v>=-2147483648 && v<=2147483647}
function literal(v) {return v>=0 && v<=9 ? String(v) : '('+v+')'}

export function parse(source) {
  check(typeof source==='string' && source.length<=LIMITS.source,'source')
  const raw=source.replace(/#[^\r\n]*/g,'').replace(/[ \t\r\n]/g,'')
  check(raw.startsWith('1:'),'version',0)
  check(raw.length<=LIMITS.wire,'wire')
  const parts=raw.slice(2).split('|')
  check(parts.length<=3,'stage')
  const fold=parts.length>1
  let arity=0, paired=false, ops=0, peak=0, offset=2
  const stages=parts.map((part,k)=>{
    const stack=[], nodes=[], cache=new Map()
    let code=''
    function intern(op,inputs=[],value) {
      const key=op+':'+(value??inputs.join(','))
      if (!cache.has(key)) {
        cache.set(key,nodes.length)
        nodes.push({op,inputs,value})
      }
      stack.push(cache.get(key))
    }
    for(let p=0;p<part.length;p++) {
      const at=offset+p, ch=part[p]
      if(ch==='(') {
        const match=/^\((-?\d{1,10})\)/.exec(part.slice(p))
        check(match && validInt(Number(match[1])),'literal',at)
        const v=Number(match[1])|0
        intern('#',[],v); code+=literal(v); p+=match[0].length-1
      } else {
        code+=ch
        if (ch>='0' && ch<='9') intern('#',[],Number(ch))
        else if (VARS.includes(ch)) {
          arity=Math.max(arity, VARS.indexOf(ch)+1); intern(ch)
        } else if ((ch==='n' && fold) || (ch==='s' && k>0) || (k===1 && 'ivu'.includes(ch))) {
          if(ch==='u') paired=true
          intern(ch)
        } else if (ch==='d' || ch==='r') {
          check(stack.length>=(ch==='d'?1:2),'underflow',at)
          if(ch==='d') stack.push(stack.at(-1))
          else {const a=stack.pop(), b=stack.pop(); stack.push(a,b)}
        } else {
          check(Object.hasOwn(OPS,ch),'opcode',at)
          const size=OPS[ch].length
          check(stack.length>=size,'underflow',at)
          check(++ops<=LIMITS.ops,'ops',at)
          intern(ch,stack.splice(-size))
        }
      }
      peak=Math.max(peak,stack.length)
      check(peak<=LIMITS.stack,'stack',at)
    }
    check(stack.length===1,'result',offset+part.length)
    offset+=part.length+1
    return {nodes, result:stack[0], code}
  })
  return {wire:'1:'+stages.map(s=>s.code).join('|'), stages, fold, paired, arity, ops, peak}
}
export const compact = source=>parse(source).wire
export function inspect(source) {
  const {wire,stages,fold,paired,arity,ops,peak}=parse(source)
  const args=VARS.slice(0,arity).split('')
  if (fold) args.push('a')
  if (paired) args.push('b')
  return {wire,args,ops,peak,nodes:stages.reduce((n,s)=>n+s.nodes.length,0)}
}

// Sample checking targets a closed set of JavaScript functions. No eval, dynamic
// imports, host objects or executable source are accepted from a peer.
export function compileCheck(source) {
  const {stages,arity,fold,paired}=parse(source)
  const steps=stages.map(({nodes,result})=>{
    const emit=nodes.map(({op,inputs:[a,b,c],value},j)=>{
      if(op==='#') return (_,r)=>{r[j]=value}
      if(!Object.hasOwn(OPS,op)) return (env,r)=>{r[j]=env[op]}
      const f=OPS[op]
      return (_,r)=>{r[j]=f(r[a],r[b],r[c])}
    })
    return (env,r)=>{for(const step of emit) step(env,r);return r[result]}
  })
  const size=Math.max(...stages.map(stage=>stage.nodes.length))
  return args=>{
    check(Array.isArray(args) && args.length===arity+Number(fold)+Number(paired),'arity')
    const env=Object.create(null)
    for(let j=0;j<arity;j++){
      check(validInt(args[j]),'i32',j);env[VARS[j]]=args[j]|0
    }
    const a=args[arity], b=args[arity+1]
    if(fold) {
      check(Array.isArray(a) && a.length<=LIMITS.samples,'array')
      env.n=a.length
      check(!paired || (Array.isArray(b) && b.length===a.length),'pair')
      check(stages[1].nodes.length*a.length<=LIMITS.work,'work')
    }
    const r=new Int32Array(size)
    env.s=steps[0](env,r)
    if(fold) for(let i=0;i<env.n;i++){
      check(validInt(a[i]) && (!paired || validInt(b[i])),'i32',i)
      env.i=i;env.v=a[i]|0;if(paired)env.u=b[i]|0
      env.s=steps[1](env,r)
    }
    return steps[2]?steps[2](env,r):env.s
  }
}
export const sample=(source,args)=>compileCheck(source)(args)

// A batch shares one version marker. The destination expands locally.
export function packet(programs) {
  check(Array.isArray(programs) && programs.length>0 && programs.length<=64,'batch')
  const packed='1:'+Array.from(programs,ir=>compact(ir).slice(2)).join(';')
  check(packed.length<=LIMITS.source,'source')
  return packed
}
export function unpack(batch) {
  check(typeof batch==='string' && batch.length<=LIMITS.source && batch.startsWith('1:'),'batch')
  const parts=batch.slice(2).split(';')
  check(parts.length<=64,'batch')
  return parts.map((body,index)=>{
    try{return compact('1:'+body)}
    catch(error){throw new IRError('item'+index+'-'+error.message)}
  })
}
// Caller supplies a tokenizer and the equivalent fallback text. Never estimate by characters.
export function choosePayload(programs,fallback,count,overhead=0) {
  const packed=packet(programs)
  check(typeof fallback==='string' && typeof count==='function','budget')
  const base=count(fallback), payload=count(packed)
  check([base,payload,overhead,payload+overhead].every(x=>Number.isSafeInteger(x)&&x>=0),'budget')
  const use=payload+overhead<base
  return {format:use?'vipromt':'fallback',text:use?packed:fallback,tokens:use?payload+overhead:base,saved:Math.max(0,base-payload-overhead)}
}
