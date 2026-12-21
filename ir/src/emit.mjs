import { parse, IRError } from './core.mjs'
export const TARGETS=Object.freeze(['py','rs','go','ts','cpp'])

// Each expression becomes a sequence of scalar SSA assignments. Shared
// subexpressions have a single destination, even across repeated 'd' opcodes.
export function transpile(source,target) {
  const p=parse(source)
  if(!TARGETS.includes(target)) throw new IRError('target')
  const py=target==='py', rs=target==='rs', go=target==='go', ts=target==='ts', cpp=target==='cpp'
  const lines=[], helpers=new Map()
  let depth=0, id=0
  const line=s=>lines.push('    '.repeat(depth)+s)
  const stmt=s=>line(s+(py||go?'':';'))
  function begin(s) {line(s+(py?':':' {'));depth++}
  function end() {depth--;if(!py)line('}')}
  function declare(name,value,mutable=false) {
    if(go) stmt(name+' := '+value)
    else stmt((py?'':cpp?'const '.repeat(+!mutable)+'std::int32_t ':rs?(mutable?'let mut ':'let '):(mutable?'let ':'const '))+name+(rs?': i32':'')+' = '+value)
  }
  function helper(name,body) {helpers.set(name,body);return name}
  const wrap=e=>py?helper('_w','def _w(x):\n    return ((x+2147483648)&4294967295)-2147483648')+'('+e+')'
    :ts?'(('+e+')|0)':cpp?'static_cast<std::int32_t>('+e+')':e
  const int=e=>py?'int('+e+')':rs?'i32::from('+e+')':go?
    helper('vpBool','func vpBool(x bool) int32 { if x { return 1 }; return 0 }')+'('+e+')':ts?'+('+e+')':'static_cast<std::int32_t>('+e+')'
  function choose(c,a,b) {
    if(py) return '('+a+' if '+c+' else '+b+')'
    if(rs) return 'if '+c+' { '+a+' } else { '+b+' }'
    if(go) return helper('vpIf','func vpIf(c bool,x,y int32) int32 { if c { return x }; return y }')+'('+c+','+a+','+b+')'
    return '('+c+' ? '+a+' : '+b+')'
  }
  function opExpr(op,a,b,c) {
    if('+-*'.includes(op)){
      if(rs) return a+'.wrapping_'+({'+':'add','-':'sub','*':'mul'})[op]+'('+b+')'
      if(ts && op==='*') return 'Math.imul('+a+','+b+')'
      return wrap((cpp?'std::int64_t('+a+')':a)+' '+op+' '+b)
    }
    if(op==='~') return rs?a+'.wrapping_neg()':wrap(cpp?'-std::int64_t('+a+')':'-'+a)
    if(op==='/' || op==='%') {
      if(py) {
        const div=helper('_q','def _q(a,b):\n    return 0 if not b else (-1 if (a<0)!=(b<0) else 1)*(abs(a)//abs(b))')
        return op==='/'?wrap(div+'('+a+','+b+')'):choose(b,a+'-'+div+'('+a+','+b+')*'+b,'0')
      }
      if(go) {
        const fn=op==='/'?'vpDiv':'vpRem'
        return helper(fn,'func '+fn+'(a,b int32) int32 { if b == 0 { return 0 }; return a '+op+' b }')+'('+a+','+b+')'
      }
      const expr=rs?a+(op==='/'?'.wrapping_div(':'.wrapping_rem(')+b+')':
        wrap((cpp?'std::int64_t('+a+')':a)+' '+op+' '+b)
      return choose(b+' != 0',expr,'0')
    }
    if('<>='.includes(op)) return int(a+' '+(op==='='?'==':op)+' '+b)
    if(op==='!') return int(a+' == 0')
    if(op==='?') return choose(a+' != 0',b,c)
    if(op==='m'||op==='M') return choose(a+(op==='m'?' < ':' > ')+b,a,b)
    if(op==='A') return choose(a+' < 0',opExpr('~',a),a)
    if(op==='t') return int(a+' > 0')+' - '+int(a+' < 0')
    if(op==='&'||op==='^') return a+' '+op+' '+b
    throw new IRError('opcode')
  }
  const count=py?'len(a)':rs?'(a.len() as i32)':go?'int32(len(a))':ts?'a.length':'static_cast<std::int32_t>(a.size())'
  function stage(k) {
    const values=[]
    const {nodes,result}=p.stages[k]
    for(const {op,value,inputs} of nodes) {
      if(op==='#') {
        const lit=String(value)
        if(go) {const name='q'+id++;declare(name,'int32('+lit+')');values.push(name)}
        else values.push(ts?'Number('+lit+')':rs?'('+lit+'i32)':cpp?'std::int32_t{'+lit+'}':value<0?'('+lit+')':lit)
      } else if(!inputs.length) {
        const input={n:count,v:'a[i]',u:'b[i]',i:rs?'(i as i32)':cpp?'static_cast<std::int32_t>(i)':go?'int32(i)':'i'}[op]
        values.push(input??op)
      } else {
        const temp='q'+id++
        declare(temp,opExpr(op,...inputs.map(i=>values[i])))
        values.push(temp)
      }
    }
    return values[result]
  }
  const names='xyzw'.slice(0,p.arity).split('')
  if(p.fold)names.push('a')
  if(p.paired)names.push('b')
  const args=names.map(name=>{
    const array=name==='a'||name==='b'
    if(rs) return name+(array?': &[i32]':': i32')
    if(ts) return name+(array?': readonly number[]':': number')
    if(go) return name+(array?' []int32':' int32')
    if(cpp) return (array?'std::span<const std::int32_t> ':'std::int32_t ')+name
    return name
  }).join(', ')
  const prefix=py?'def f':go?'func F':rs?'pub fn f':ts?'export function f':'inline std::int32_t f'
  begin(prefix+'('+args+')'+(go?' int32':rs?' -> i32':ts?': number':''))
  if(p.fold) {
    const bad=py?'len(a)>2147483647'+(p.paired?' or len(a)!=len(b)':''):
      rs?'a.len()>2147483647'+(p.paired?' || a.len()!=b.len()':''):
      go?'len(a)>2147483647'+(p.paired?' || len(a)!=len(b)':''):
      ts?'a.length>2147483647'+(p.paired?' || a.length!==b.length':''):
      'a.size()>2147483647'+(p.paired?' || a.size()!=b.size()':'')
    if(py)line('if '+bad+': raise ValueError("length")')
    else if(rs)line('assert!(!('+bad+'), "length");')
    else if(go)line('if '+bad+' { panic("length") }')
    else if(ts)line('if ('+bad+') throw new RangeError("length");')
    else line('if ('+bad+') throw std::invalid_argument("length");')
    declare('s',stage(0),true)
    begin(py?'for i in range(len(a))':rs?'for i in 0..a.len()':go?'for i := 0; i < len(a); i++':
      ts?'for (let i=0; i<a.length; ++i)':'for (std::size_t i=0; i<a.size(); ++i)')
    stmt('s = '+stage(1))
    end()
    if(go && p.stages[2] && !p.stages[2].code.includes('s')) line('_ = s')
  }
  const result=!p.fold?stage(0):p.stages[2]?stage(2):'s'
  stmt('return '+(ts?'('+result+'|0)':result))
  end()
  const header=go?'package vipromt':cpp?'#include <cstdint>\n#include <span>\n#include <stdexcept>':''
  return [header,...helpers.values(),lines.join('\n')].filter(Boolean).join('\n\n')+'\n'
}
