export type Target='py'|'rs'|'go'|'ts'|'cpp'
export type Args=readonly (number|readonly number[])[]
export const TARGETS: readonly Target[]
export const VERSION: string
export const LIMITS: Readonly<Record<'source'|'wire'|'ops'|'stack'|'samples'|'work',number>>
export class IRError extends Error { constructor(code:string,at?:number); code:string;at?:number }
export function compact(ir:string):string
export function inspect(ir:string):{wire:string,args:string[],ops:number,peak:number,nodes:number}
export function compileCheck(ir:string):(args:Args)=>number
export function sample(ir:string,args:Args):number
export function transpile(ir:string,to:Target):string
export function packTrits(xs:readonly number[]|Int8Array):{count:number,data:Uint8Array}
export function unpackTrits(packet:{count:number,data:Uint8Array}):Int8Array
export function packet(programs:readonly string[]):string
export function unpack(batch:string):string[]
export function choosePayload(programs:readonly string[],fallback:string,count:(text:string)=>number,overhead?:number):{format:'vipromt'|'fallback',text:string,tokens:number,saved:number}
