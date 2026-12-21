// Single stateless endpoint for a private authenticated Sites deployment.
import {jsonLine} from '../src/mcp.mjs'
const page=`<!doctype html><html lang="vi"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>ViPromt IR · MCP</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#101316;color:#f2f4f7;font:17px/1.6 system-ui,sans-serif}
main{max-width:760px;margin:9vh auto;padding:0 24px}
header,footer{display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px;align-items:center;color:#b4c3cb;font:14px ui-monospace,monospace}
header{border-bottom:1px solid #364047;padding-bottom:18px}
span,code{color:#9cfad3}h1{font-size:clamp(2.3rem,7vw,4.2rem);line-height:1.04;letter-spacing:-.055em;margin:48px 0 18px}
h2{font-size:1.15rem;margin:32px 0 8px}p{color:#c5cdd3;margin:8px 0}
pre{background:#182025;padding:18px;border:1px solid #35434a;border-radius:10px;white-space:pre-wrap;overflow-wrap:anywhere;font:16px/1.6 ui-monospace,monospace}
footer{margin:40px 0;border-top:1px solid #364047;padding-top:18px}a{color:inherit;text-underline-offset:4px}
</style>
<main><header><b>VIPROMT / IR</b><span>MCP · v0.1.0</span></header>
<h1>Mã gọn giữa các agent</h1>
<p>Agent gửi một chuỗi IR. Bên nhận kiểm tra, tính thử hoặc sinh mã Python, Rust, Go, TypeScript và C++20.</p>
<h2>Dùng trong ChatGPT</h2>
<p>Chọn plugin <b>ViPromt IR</b> rồi thử yêu cầu sau.</p>
<pre>Gọi ViPromt để tính tích vô hướng của [1,-1,0,1] và [4,3,7,-2]. Chỉ trả kết quả.</pre>
<h2>Lời gọi mẫu</h2>
<pre><code>{"ir":"1:0|svu*+","args":[[1,-1,0,1],[4,3,7,-2]]}</code>
Kết quả   -1</pre>
<p>Chỉ gửi <code>ir</code> để kiểm tra cú pháp. Thêm <code>args</code> để tính thử hoặc <code>to</code> để xuất mã nguồn. Mỗi lời gọi xử lý độc lập, không chạy mã nguồn do người dùng tải lên.</p>
<h2>Gửi nhiều phép tính</h2><p>Gộp tối đa 64 chương trình trong một lần kiểm tra. Với <code>{"ir":"1:xt;xy+"}</code>, công cụ trả <code>ok 2</code>. Hãy tách gói bằng SDK ở đầu nhận. Chi phí gọi công cụ có thể lớn hơn phần mã tiết kiệm được nếu chỉ dùng một lần.</p>
<footer><span>POST /mcp</span><a href="https://github.com/xulytiengviet/vipromt">GitHub · xulytiengviet/vipromt</a></footer></main></html>`
export default {
  async fetch(request) {
    const path=new URL(request.url).pathname
    const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
    if(path==='/' && request.method==='GET')return new Response(page,{headers:{
      ...headers,'Content-Type':'text/html; charset=utf-8',
      'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'"}})
    if(path!=='/mcp')return new Response(null,{status:404})
    if(request.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}})
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')||''))return new Response(null,{status:415})
    const limit=131072
    if(Number(request.headers.get('content-length'))>limit)return new Response(null,{status:413})
    const reader=request.body?.getReader()
    const decoder=new TextDecoder()
    let body='',bytes=0
    while(reader){
      const {done,value}=await reader.read()
      if(done)break
      bytes+=value.length
      if(bytes>limit){await reader.cancel();return new Response(null,{status:413})}
      body+=decoder.decode(value,{stream:true})
    }
    const reply=jsonLine(body+decoder.decode())
    return reply===null?new Response(null,{status:202}):Response.json(reply,{headers})
  }
}
