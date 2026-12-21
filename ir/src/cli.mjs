#!/usr/bin/env node
import {compact, inspect, packet, unpack, sample, transpile} from './index.mjs'
import {sigil} from '../integrations/sigil.mjs'
import {spawnSync} from 'node:child_process'
const [command,source,arg]=process.argv.slice(2)
try {
  let output
  switch(command) {
    case 'pack':output=packet(JSON.parse(source));break
    case 'unpack':output=JSON.stringify(unpack(source));break
    case 'check':output=JSON.stringify(inspect(source));break
    case 'compact':output=compact(source);break
    case 'emit':output=arg==='sigil'?sigil(source):transpile(source,arg);break
    case 'sample':output=String(sample(source,JSON.parse(arg)));break
    case 'run': {
      // Re-serialize validated JSON as data on stdin. Only generated Python is executable.
      const args=JSON.parse(arg), expected=sample(source,args)
      const program='import json,sys\n'+transpile(source,'py')+'print(f(*json.load(sys.stdin)))\n'
      const proc=spawnSync(process.env.VIPROMT_PYTHON||'python'+(process.platform==='win32'?'':'3'),
        ['-I','-S','-c',program],{input:JSON.stringify(args),encoding:'utf8',timeout:5000,maxBuffer:65536})
      if(proc.error || proc.status!==0)throw Error('Python 3 failed: '+(proc.error?.message??proc.stderr.slice(0,500)))
      output=proc.stdout.trim()
      if(output!==String(expected))throw Error('target mismatch')
      break
    }
    default:throw Error('vipromt check|compact IR / emit IR py|rs|go|ts|cpp|sigil / sample|run IR JSON_ARGS')
  }
  process.stdout.write(output+(output.endsWith('\n')?'':'\n'))
} catch(error) {
  console.error(error instanceof SyntaxError?'Invalid JSON arguments':error.message)
  process.exitCode=1
}
