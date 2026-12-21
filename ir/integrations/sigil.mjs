// Sigil v1 leaf export for scalar wrapping arithmetic on a 64-bit compiler host.
// Contract computation follows compiler/src/hash.rs (usize is eight bytes there).
import {createHash} from 'node:crypto'
import {parse,IRError} from '../src/core.mjs'
export function contractHash(inputs,size=4) {
  const h=createHash('sha256')
  function parameter(name) {
    h.update(name).update(new Uint8Array([1,size,0,0,0,0,0,0,0]))
  }
  h.update('INPUTS:')
  inputs.forEach(parameter)
  h.update('OUTPUTS:')
  parameter('result')
  h.update('REQUIRES:GUARANTEES:').update(new Uint8Array([1,2,3]))
  return h.digest('hex').slice(0,8)
}
export function sigil(source) {
  const {fold,arity,stages}=parse(source)
  if(fold)throw new IRError('sigil-subset')
  const names='xyzw'.slice(0,arity).split('')
  const ops={'+':'IADD','-':'ISUB','*':'IMUL','~':'INEG','&':'AND','^':'XOR'}
  const lines=['BEHAVIOR vipromt-kernel','','DESCRIPTION','  Pure i32 kernel.','','CONTRACT',
    ...names.map(n=>'  INPUT '+n+' int 4'),'  OUTPUT result int 4',
    '  GUARANTEES pure no_alloc writes_output','','HASH '+contractHash(names),'','IMPLEMENTATION']
  const vals=[]
  for (const {op,inputs,value} of stages[0].nodes) {
    if(op==='#') {vals.push(String(value));continue}
    const v='q'+vals.length
    if(names.includes(op))lines.push('  '+v+' = LOAD '+op+' 4')
    else {
      if(!Object.hasOwn(ops,op))throw new IRError('sigil-subset')
      lines.push('  '+v+' = '+ops[op]+' '+inputs.map(i=>vals[i]).join(' ')+' 4')
    }
    vals.push(v)
  }
  lines.push('  STORE result '+vals[stages[0].result]+' 4','END','')
  return lines.join('\n')
}
