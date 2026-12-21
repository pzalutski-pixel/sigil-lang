'use strict';
const fs = require('node:fs');
const crypto = require('node:crypto');
const vm = require('node:vm');
const C = require('../specs/integration.v1.json');
const digest = b => crypto.createHash('sha256').update(b).digest('hex');
const blob = b => crypto.createHash('sha1').update(Buffer.from('blob '+b.length+'\0')).update(b).digest('hex');
const MODES = new Set(['cqn','cvn','cvss']);
function check(v,m){if(!v)throw new Error(m);}
function input(s,max=16384){check(typeof s==='string' && s.length<=max && s.isWellFormed(),'invalid text or budget');return s;}
function mode(m){check(MODES.has(m),'unknown source mode');return m;}
function plain(x){return JSON.parse(JSON.stringify(x));}
function loadCore(path){
  return loadCoreBytes(fs.readFileSync(path));
}
function loadCoreBytes(bytes){
  check(digest(bytes)===C.converter.sha256,'converter SHA-256 mismatch');
  // Execute only the exact trusted, pinned upstream bytes. vm is not a security sandbox.
  const ctx={module:{exports:{}}};
  vm.runInNewContext(bytes.toString('utf8'),ctx,{timeout:1000,filename:'pinned-converter.cjs'});
  const a=ctx.module.exports;
  check(a.VERSION===C.converter.version,'converter version');
  const t=plain(a.selfTest()), audit=plain(a.audit());
  check(t.ok===true && t.tests===C.converter.self_tests && t.failures.length===0,'converter self-test');
  for(const [k,v] of Object.entries(C.converter.audit))check(audit[k]===v,'audit drift: '+k);
  function inspect(word,source='cvss'){
    input(word,256);mode(source);
    check(source!=='cqn','reverse candidates require cvn or cvss');
    check(/^[a-zA-Z]+$/.test(word),'inspect requires one ASCII code word');
    const r=plain(a.inspectWord(word,source));
    return {...r,status:r.sources.length===0?'unresolved-or-literal':r.ambiguous?'ambiguous':'candidate'};
  }
  function convert(text,source='cqn'){
    input(text);mode(source);
    const result=plain(a.convert(text,source));
    const candidates=[];
    if(source!=='cqn'){
      // Scan original input, not normalized output. No silent discard of unknown tokens.
      for(const m of text.matchAll(/[\p{L}\p{M}]+/gu)){
        const start=Array.from(text.slice(0,m.index)).length;
        const end=start+Array.from(m[0]).length;
        const info=/^[a-zA-Z]+$/.test(m[0])&&m[0].length<=256?inspect(m[0],source):{status:'literal-or-unresolved',candidates:[]};
        candidates.push({start,end,raw:m[0],...info});
      }
    }
    return {schema:'vicore.text/1',source,raw:text,offset_unit:'unicode-codepoint',converter_sha256:C.converter.sha256,converted:result,reverse_candidates:candidates,lossless:false};
  }
  return Object.freeze({convert,inspect,audit:()=>plain(audit),selfTest:()=>plain(t),contract:()=>plain(C)});
}
function loadRegistry(path){
  return loadRegistryBytes(fs.readFileSync(path));
}
function loadRegistryBytes(b){
  check(blob(b)===C.tinykk.registry_blob,'registry blob mismatch');
  const j=JSON.parse(b.toString('utf8'));check(j.schema==='cvnss.shared-library/1'&&Array.isArray(j.projects),'registry schema');
  return j;
}
module.exports={loadCore,loadRegistry,loadCoreBytes,loadRegistryBytes,contract:()=>plain(C)};
