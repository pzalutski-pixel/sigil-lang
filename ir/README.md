# ViPromt IR 0.1.0

ViPromt là IR cho hai agent trao đổi phép tính số nguyên. Agent gửi một chuỗi,
agent nhận kiểm tra và sinh mã đích khi cần. Chỉ có một kết quả i32 cho mỗi
chương trình. Phiên bản này dùng được cho các phép tính vô hướng, chấm điểm,
điều kiện và duyệt một hoặc hai dãy. Chưa có số thực, chuỗi, đệ quy, tệp,
mạng hay chương trình nhiều hàm.

[Đặc tả](SPEC.md) · [24 tác vụ](examples/tasks.mjs) · [Kết quả chi tiết](bench/results.json) · [Sigil v1](../docs/SIGIL-LANGUAGE-REFERENCE.md)

## Chạy thử trên Windows, Linux hoặc macOS

Mở terminal trong thư mục `ir`. Dùng Node.js 22.17 trở lên, không cần cài
thư viện npm. Riêng lệnh `run` dùng thêm Python 3 và so sánh kết quả thực thi
với bộ kiểm tra mẫu. Trên Windows, đặt `VIPROMT_PYTHON` nếu cần chỉ định Python.

```powershell
node src/cli.mjs check '1:0|svu*+'
node src/cli.mjs run '1:0|svu*+' '[[1,-1,0,1],[4,3,7,-2]]'
node src/cli.mjs emit '1:0|svu*+' rs
node src/cli.mjs emit '1:xy+' sigil
```

Tích vô hướng cho kết quả **-1**. Mã `1:0|svu*+` khởi tạo tổng 0, sau đó
cộng tích của từng cặp phần tử. Đích `py`, `rs`, `ts`, `cpp` xuất hàm `f`.
Đích `go` xuất `vipromt.F`. Mỗi lần sinh một đơn vị nguồn riêng.

## SDK cho hai agent

```js
import {packet, unpack, transpile, sample, packTrits} from './src/index.mjs'

const msg = packet(['1:xt', '1:0|svu*+']) // "1:xt;0|svu*+"
// Chỉ truyền msg. Agent nhận mở gói và biên dịch tại chỗ.
const [,dot] = unpack(msg)
const rust = transpile(dot, 'rs')
const cpp = transpile(dot, 'cpp')
const check = sample(dot, [[1,-1,0,1],[4,3,7,-2]]) // -1
const trits = packTrits([-1,0,1,1,0]) // 1 byte dữ liệu và số phần tử riêng
```

- `compact` kiểm tra, bỏ chú thích và khoảng trắng. `inspect` trả chữ ký, số phép toán và đỉnh ngăn xếp.
- `compileCheck` hạ đồ thị sang các hàm JavaScript cố định để kiểm tra mẫu. MCP không chạy shell, Python hay mã nguồn tùy ý. `run` ở CLI mới thực thi Python do trình sinh tạo ra.
- `choosePayload(programs, fallback, count, overhead)` chọn gói khi tổng token thấp hơn phương án có cùng ý nghĩa do bên gọi cung cấp. Truyền bộ đếm thật của mô hình và chi phí phụ đã biết. SDK không tự suy ra tokenizer từ tên mô hình.
- Dùng `npm pack` để đóng gói SDK cục bộ. Gói có khai báo TypeScript và hai lệnh `vipromt`, `vipromt-mcp`. Tên gói trong dự án chưa hàm ý đã xuất bản lên npm.

## Plugin và MCP

Plugin riêng trong ChatGPT hiển thị tên **ViPromt IR**. Khi đã kết nối, có thể yêu cầu
“Dùng ViPromt kiểm tra hai chương trình tính dấu và cộng hai số trong một gói”.
Chỉ gửi dữ liệu được phép chia sẻ với máy chủ. Với máy cục bộ, cấu hình
MCP stdio dưới đây dùng đường dẫn ví dụ. Thay bằng đường dẫn thực tế của bản sao.

```json
{"mcpServers":{"vipromt":{"command":"node","args":["C:/dev/vipromt/ir/src/stdio.mjs"]}}}
```

| Đối số của công cụ vipromt | Kết quả |
| --- | --- |
| `{"ir":"1: x t"}` | `1:xt` |
| `{"ir":"1:xt;xy+"}` | `ok 2` |
| `{"ir":"1:0\|svu*+","args":[[1,-1,0,1],[4,3,7,-2]]}` | `-1` |
| `{"ir":"1:xt","to":"py"}` | Mã Python |

Chọn một trong hai trường `args` hoặc `to` cho một chương trình. Mỗi lô chỉ
kiểm tra cú pháp. Lỗi trả mã ngắn như `underflow@3`. Hướng dẫn cho agent
nằm trong [gói plugin cục bộ](agent/skills/vipromt/SKILL.md). Gói hướng dẫn
có thể dùng độc lập, phần MCP stdio được cấu hình riêng. Máy chủ HTTP dùng
chung logic qua [worker.mjs](integrations/worker.mjs), dựa vào lớp xác thực
của máy chủ triển khai. Không đưa endpoint đó ra Internet mà thiếu kiểm soát truy cập.

## Đo token

24 bài nhỏ tự thiết kế, có ví dụ số học, trit, tích vô hướng, đếm, khoảng cách
và trung bình. Mỗi Python lambda viết tay được kiểm tra trên mẫu đi kèm.
Python tham chiếu dùng số nguyên thông thường trên miền mẫu, không cộng thêm
mã xử lý tràn. So sánh cũng có biểu thức Python bỏ chữ ký. Kết quả tính trên
đúng chuỗi ASCII gửi đi, bằng BPE với bảng hạng đã kiểm SHA-256.

| Dữ liệu 24 bài | o200k_base | cl100k_base |
| --- | ---: | ---: |
| Tổng từng Python lambda riêng | 331 | 327 |
| Tổng từng IR riêng | 168 | 166 |
| 24 lambda ghép bằng xuống dòng | 336 | 332 |
| 24 biểu thức Python ghép bằng xuống dòng | 254 | 250 |
| Một gói IR chung phiên bản | 145 | 143 |
| Cả yêu cầu và hồi đáp JSON-RPC kiểm tra gói | 206 | 203 |
| Tính thêm định nghĩa công cụ một lần | 433 | 426 |

Với o200k_base, riêng gói ngắn hơn 56,85% so với nhóm lambda và 42,91% so với
nhóm biểu thức. Cộng định nghĩa công cụ vào lần kiểm tra đầu làm tổng lớn hơn
nhóm lambda 28,87%. Nếu định nghĩa được dùng chung đúng một lần thì hai lô
tương tự có tổng 639 so với 672 token. Con số này là phép tính trên chuỗi
tuần tự hóa. ChatGPT có thể đóng gói công cụ theo cách khác.

Không đo mức tiêu hao Astra 6.3, token suy luận, phí API, thời gian huấn luyện,
số lượt sửa lỗi của agent hay hạn mức thuê bao. Không có cơ chế thay đổi cách
ChatGPT tính hạn mức. Nên truyền IR trực tiếp khi hai đầu đã biết quy ước.
Với tác vụ nhỏ, so sánh cả chi phí công cụ trước khi dùng và tránh yêu cầu trả
lại toàn bộ mã đích trong cùng ngữ cảnh.

## Kiểm thử và tái lập

```sh
npm test
node tests/parity.mjs
node tests/parity.mjs --all
python3 -m pip install tiktoken==0.12.0
node bench/measure.mjs
node bench/measure.mjs --ranks /path/to/rank-files
```

Chế độ `--all` yêu cầu Python, Node, tsc, g++ hỗ trợ C++20 với UBSan, rustc và Go.
Bộ đối chiếu sinh 51 chương trình, 2.064 ca mỗi đích. Khi thiếu trình biên dịch,
chế độ mặc định in SKIP. Kiểm tra ngoại tuyến cần Python 3.11+ và hai tệp
`o200k_base.tiktoken`, `cl100k_base.tiktoken` tương ứng với
[OpenAI tiktoken](https://github.com/openai/tiktoken/blob/main/tiktoken_ext/openai_public.py).
Quy trình CI đối chiếu tệp kết quả với thư viện tiktoken.

## Tái sử dụng

- [Sigil tại commit gốc](https://github.com/xulytiengviet/vipromt/tree/9c7de956d926fba2f9d5c0598b35c57fb6399f7f) giữ nguyên Rust/LLVM. Lớp mới dùng đồ thị biểu thức, xuất một tập con hành vi vô hướng và tính mã hợp đồng theo [hash.rs](../compiler/src/hash.rs). Bài kiểm tra [Sigil trên Linux](tests/sigil.sh) biên dịch một hàm tổng bình phương qua LLVM, liên kết C và thử năm cặp số.
- [ViCore 0.3.0](https://github.com/xulytiengviet/vicore/tree/4d92cb3900cba771e18877ff030d97836b1f123b) được giữ nguyên ba tệp theo [NOTICE](NOTICE). [TinyKk](https://github.com/xulytiengviet/TinyKk/blob/3df024c30e4add54f5aefddae32d14ef8875352a/specs/shared-library.v1.json) chỉ làm danh mục đối chiếu. Không thay đổi ID đặc trưng.
- [Adapter CVNSS4.0](integrations/vicore.mjs) dùng `annotated(ir,text,converterPath,mode)` tại máy người dùng. ViCore kiểm tra SHA-256, phiên bản 5.0.0-audit-safe và 23 ca tự kiểm thử. Đặt `VIPROMT_CONVERTER` khi chạy kiểm thử tích hợp. Văn bản gốc và ứng viên giải mã nằm ngoài chuỗi IR. Không dùng mã CVSS làm định danh duy nhất và không phát hành kèm bộ chuyển đổi.
