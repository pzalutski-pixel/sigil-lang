import {test} from 'node:test'
import assert from 'node:assert/strict'
import worker from '../integrations/worker.mjs'
const post=body=>worker.fetch(new Request('https://local/mcp',{method:'POST',headers:{'content-type':'application/json'},body}))
test('HTTP endpoint and private browser entry',async()=>{
  const page=await worker.fetch(new Request('https://local/'))
  assert.match(await page.text(),/ViPromt IR/)
  assert.equal((await post('x'.repeat(131073))).status,413)
  assert.equal((await post('{"jsonrpc":"2.0","method":"notifications/initialized"}')).status,202)
  const r=await post(JSON.stringify({jsonrpc:'2.0',id:0,method:'tools/call',params:{name:'vipromt',arguments:{ir:'1:0|svu*+',args:[[1,-1,0,1],[4,3,7,-2]]}}}))
  assert.equal((await r.json()).result.content[0].text,'-1')
})
