// Compile actual generated functions into isolated test programs. No peer source
// is loaded here. All IR and inputs are generated inside this test harness.
import {spawnSync} from 'node:child_process'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {tasks} from '../examples/tasks.mjs'
import {sample,transpile,inspect} from '../src/index.mjs'

const programs=new Set([...tasks.map(t=>t[1]),...[
  'x~','x!','xA','xyt+','xy/','xy%','xy=','xy^','xy&','xyr-','xyz?','xyd*+','(2147483647)1+',
  '(-2147483648)(-1)/','(-2147483648)A','(27)3%','1(-1)<','1|s','1|s|n','n|svi*+|st',
  'x|svy>v0?+|szM','0|suv-m','0|su+','0|siv*+|sn%','0|v|1','(-2)3*','1|si^','x|sn+'
].map(x=>'1:'+x)])
let seed=0x513
const random=()=>seed=(Math.imul(1664525,seed)+1013904223)|0
const pool=[-2147483648,-2147483647,-19,-2,-1,0,1,2,11,2147483646,2147483647]
const cases=[]
for(const wire of programs){
  const {args}=inspect(wire)
  const vectors=[]
  for(let j=0;j<40;j++) {
    const input=args.map((a,k)=>{
      if(a==='a'||a==='b')return Array.from({length:j%9},(_,i)=>j<12?pool[(i+k+j)%pool.length]:random())
      return j<11?pool[(j+k)%11]:j<22?pool[j-11]:j<33?(k===0?pool[j-22]:-1):random()
    })
    vectors.push([input,sample(wire,input)])
  }
  for(const [_,s,,,args,expected] of tasks) if(s===wire)vectors.push([args,expected])
  cases.push({wire,vectors})
}
const count=cases.reduce((n,c)=>n+c.vectors.length,0)
const strict=process.argv.includes('--all')
const root=mkdtempSync(join(tmpdir(),'vipromt-'))
function file(path,s){writeFileSync(join(root,path),s)}
function run(cmd,args) {
  const r=spawnSync(cmd,args,{cwd:root,encoding:'utf8',timeout:120000,maxBuffer:8000000})
  if(r.error || r.status!==0) throw Error(cmd+' failed: '+(r.error||r.stderr||r.stdout).toString().slice(0,2400))
}
const available=(cmd,args)=>spawnSync(cmd,args,{timeout:5000}).status===0
function requireCompiler(cmd,args){
  if(available(cmd,args))return true
  if(strict)throw Error('missing '+cmd)
  console.log('SKIP '+cmd+' (compiler unavailable)')
  return false
}
const js=JSON.stringify
function format(args,target){
  return args.map(v=>!Array.isArray(v)?String(v):target==='rs'?'&'+js(v):
    (target==='cpp'?'std::vector<std::int32_t>':'[]int32')+'{'+v.join(',')+'}').join(',')
}
try {
  const py=process.env.VIPROMT_PYTHON||'python3'
  const gpp=process.env.CXX||'g++'
  let python='', ts='', rust='', cpp='#include <vector>\n#include <cassert>\n#include <cstdint>\n#include <span>\n#include <stdexcept>\n', go='package main\n'
  let crun='',grun='',rrun=''
  for(const [i,{wire,vectors}] of cases.entries()) {
    const fn='f'+i
    python+=transpile(wire,'py')+'for a,r in '+js(vectors)+':\n    assert f(*a)==r, ('+js(wire)+',a,f(*a),r)\n'
    // Call through a typed wrapper with fixtures parsed from JSON (heterogeneous arity).
    ts+=transpile(wire,'ts').replace('function f(','function '+fn+'(')+
      'for (const [a,r] of JSON.parse('+js(js(vectors))+')) if (Reflect.apply('+fn+',null,a)!==r) throw Error('+js(wire)+')\n'
    rust+='mod '+fn+' {\n'+transpile(wire,'rs')+'}\n'
    go+=transpile(wire,'go').replace('package vipromt','').replaceAll('vp',fn+'vp').replace('func F(', 'func '+fn+'(')
    cpp+='namespace '+fn+' {\n'+transpile(wire,'cpp').replace(/^#include.*\n/gm,'')+'}\n'
    for(const [args,y] of vectors){
      crun+='assert('+fn+'::f('+format(args,'cpp')+') == '+y+');\n'
      grun+='if '+fn+'('+format(args,'go')+') != '+y+' { panic("'+fn+'") }\n'
      rrun+='assert_eq!('+fn+'::f('+format(args,'rs')+'), '+y+');\n'
    }
  }
  file('p.py',python);run(py,['-I','-S','p.py']);console.log('Python PASS',count)
  file('p.mts',ts);run(process.execPath,['--experimental-strip-types','p.mts']);console.log('TypeScript (Node strip-types) PASS',count)
  if(requireCompiler('tsc',['--version'])) {
    run('tsc',['--noEmit','--strict','--target','ES2022','--module','nodenext','p.mts']);console.log('tsc PASS')
  }
  const exe=name=>join(root,name+(process.platform==='win32'?'.exe':''))
  if(requireCompiler(gpp,['--version'])){
    file('p.cpp',cpp+'int main(){\n'+crun+'}\n')
    run(gpp,['-std=c++20','-O0','-fsanitize=undefined','-fno-sanitize-recover=undefined','p.cpp','-o',exe('cpp')])
    run(exe('cpp'),[]);console.log('C++20 UBSan PASS',count)
  }
  if(requireCompiler('rustc',['--version'])){
    file('p.rs',rust+'fn main(){\n'+rrun+'}\n')
    run('rustc',['--edition=2021','-Awarnings','p.rs','-o',exe('rust')])
    run(exe('rust'),[]);console.log('Rust PASS',count)
  }
  if(requireCompiler('go',['version'])){
    file('p.go',go+'func main(){\n'+grun+'}\n')
    run('go',['run','p.go']);console.log('Go PASS',count)
  }
  assert.ok(count>2000)
  console.log(cases.length,'programs,',count,'cases per executing target')
} finally {rmSync(root,{recursive:true,force:true})}
