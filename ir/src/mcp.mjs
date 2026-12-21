import {compact, unpack, sample, VERSION, IRError} from './core.mjs'
import {transpile, TARGETS} from './emit.mjs'

export const GUIDE='ViPromt wrap i32 postfix 1:xy+ (x+y). xyzw args, digits or (int), +-*/% <>= ! & ^ ~neg Aabs m/M min/max t sign d dup r swap ? cond yes no. /% truncate or 0. 1:seed|step[|finish] folds a,b after scalars. s state v/u items i index n length. Dot 1:0|svu*+. args tests OR to emits. Validate batches 1:xt;xy+ once, expand locally.'
export const TOOL={
  name:'vipromt',description:GUIDE,
  inputSchema:{type:'object',properties:{
    ir:{type:'string'},
    args:{type:'array',items:{anyOf:[{type:'integer'},{type:'array',items:{type:'integer'}}]}},
    to:{type:'string',enum:TARGETS}
  },required:['ir'],additionalProperties:false},
  annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}
}
const isObject=o=>o!==null && typeof o==='object' && !Array.isArray(o)
const proto='2026-07-28'
const rpc=(id,result)=>({jsonrpc:'2.0',id,result})
const fault=(id,code,message)=>({jsonrpc:'2.0',id,error:{code,message}})
export function handle(req) {
  if(!isObject(req) || req.jsonrpc!=='2.0' || typeof req.method!=='string' ||
    (Object.hasOwn(req,'id') && typeof req.id!=='string' && !Number.isSafeInteger(req.id)))
    return fault(null,-32600,'Invalid request')
  if(!Object.hasOwn(req,'id'))return null
  const {method,id,params={}}=req
  if(!isObject(params))return fault(id,-32602,'Invalid params')
  switch(method) {
    case 'server/discover': return rpc(id,{supportedVersions:[proto],capabilities:{tools:{}}})
    case 'initialize': return rpc(id,{
      protocolVersion:[proto,'2025-11-25','2025-06-18','2025-03-26','2024-11-05'].includes(params.protocolVersion)?params.protocolVersion:'2025-11-25',
      capabilities:{tools:{}},serverInfo:{name:'vipromt',version:VERSION}
    })
    case 'ping': return rpc(id,{})
    case 'tools/list': return rpc(id,{tools:[TOOL]})
    case 'tools/call': {
      if(params.name!==TOOL.name || !isObject(params.arguments))return fault(id,-32602,'Invalid tool')
      const {ir,to,args}=params.arguments
      try {
        if(Object.keys(params.arguments).some(k=>!['ir','args','to'].includes(k)) ||
           (args!==undefined && to!==undefined))throw new IRError('choose-args-or-to')
        if(typeof ir==='string' && ir.replace(/#[^\r\n]*/g,'').includes(';')) {
          if(args!==undefined || to!==undefined || ir.includes('#'))throw new IRError('batch-validate-only')
          return rpc(id,{content:[{type:'text',text:'ok '+unpack(ir).length}]})
        }
        const text=to!==undefined?transpile(ir,to):args!==undefined?String(sample(ir,args)):compact(ir)
        return rpc(id,{content:[{type:'text',text}]})
      } catch(err) {
        return rpc(id,{content:[{type:'text',text:err instanceof IRError?err.message:'invalid'}],isError:true})
      }
    }
    default:return fault(id,-32601,'Method not found')
  }
}
export function jsonLine(line) {
  try{return handle(JSON.parse(line))}
  catch{return fault(null,-32700,'Parse error')}
}
