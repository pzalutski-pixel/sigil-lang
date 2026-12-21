import { IRError } from './core.mjs'
// Low digit first. Store the exact count separately so padding is unambiguous.
export function packTrits(xs) {
  if (!(Array.isArray(xs) || xs instanceof Int8Array)) throw new IRError('trits')
  const data = new Uint8Array(Math.ceil(xs.length/5))
  for (let i=0;i<xs.length;i++) {
    if (xs[i]!==-1 && xs[i]!==0 && xs[i]!==1) throw new IRError('trit',i)
    data[Math.floor(i/5)] += (xs[i]+1)*3**(i%5)
  }
  return {count:xs.length,data}
}
export function unpackTrits({count,data}) {
  if (!Number.isSafeInteger(count) || count<0 || !(data instanceof Uint8Array) ||
      data.length!==Math.ceil(count/5)) throw new IRError('size')
  const out=new Int8Array(count)
  for(let j=0;j<data.length;j++) {
    let b=data[j]
    for(let k=5*j;k<Math.min(count,5*j+5);k++) {
      out[k]=b%3-1
      b=Math.floor(b/3)
    }
    if(b) throw new IRError('padding',j)
  }
  return out
}
