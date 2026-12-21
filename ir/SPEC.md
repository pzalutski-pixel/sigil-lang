# ViPromt wire 1

A program computes one signed 32-bit result. The peer sends printable ASCII.
The receiver validates the entire message before producing target source.
The wire never contains user-defined identifiers, executable strings, imports
or file paths. Signatures are positional. There is no shared mutable state.

```ebnf
program = "1:", body ;
batch   = "1:", body, { ";", body } ;
body    = expr, [ "|", expr, [ "|", expr ] ] ;
expr    = item, { item } ;
item    = "x"|"y"|"z"|"w"|"n"|"s"|"v"|"u"|"i" | digit
        | "(", ["-"], digit, { digit }, ")" | op ;
op      = "+"|"-"|"*"|"/"|"%"|"~"|"A"|"t"|"!"|"m"|"M"|"&"|"^"
        | "<"|">"|"="|"?"|"d"|"r" ;
digit   = "0"|"1"|"2"|"3"|"4"|"5"|"6"|"7"|"8"|"9" ;
```

A digit pushes itself. Parenthesized decimal literals accept up to ten digits
and must fit i32. A parenthesized nonnegative digit becomes a single digit.
The single-program authoring frontend discards ASCII space, tab, CR, LF and
`#` through end of line before parsing. Agents send the compact form.
A batch contains no comments and shares one version marker. It returns a
single short validation acknowledgement. Expand with `unpack` before emitting.
Batch error item indexes and compact program error positions start at zero.

## Semantics

The stack is empty at entry to each stage. A stage must end with exactly
one value. Operands below are in push order, oldest first.

| Token | Effect |
| --- | --- |
| x y z w | Scalar arguments in order, through the highest referenced slot. Using z also requires x and y. |
| d / r | Duplicate top / swap top two. |
| + - * | Add, subtract, multiply with signed 32-bit wrap. |
| / % | Truncating division and remainder with dividend sign. Both return zero on zero divisor. MIN / -1 wraps to MIN. |
| ~ A t ! | Negate, absolute value, sign trit, zero test. abs(MIN) is MIN. |
| m M | Minimum, maximum. |
| & ^ | Bitwise AND and XOR. |
| < > = | Less, greater, equal. All predicates yield 0 or 1. |
| ? | Pop condition, yes and no in push order. Nonzero selects yes. Both branches are pure values computed before selection. |

One stage is scalar. Two or three stages mean `seed|step[|finish]`.
Array a follows the scalar arguments. A reference to u adds a second array b
of the same length. n is the common length in all fold stages. The seed
initializes s. For i from 0 to n-1 the step replaces s, with v=a[i] and
u=b[i]. Only the step may read i, v, u. Only step and finish may read s.
An empty array leaves s at the seed. A finish expression maps s to the final
result, otherwise the result is s.

Examples include `1:xy+;xt` for a batch of add and sign, `1:xd*yd*+` for
squared norm, `1:0|svu*+` for dot, `1:0|sv+|sn/` for truncated mean
and `1:0|s(27)*v+` for Horner evaluation in radix 27. The Horner program
accepts arbitrary i32 coefficients. Check 0–26 in the caller for base-27 digits.

## Limits and storage

- 4,096 input code units, 512 compact characters per program, 64 programs per batch, 32 stack slots, 192 arithmetic, comparison or selection operations per program. Repeated identical subexpressions share a node within a stage.
- The sample checker accepts at most 4,096 elements per array and 131,072 step node visits. MCP caps HTTP bodies at 128 KiB and stdio lines at 131,072 code units.
- Generated functions assume valid i32 scalar and element inputs. Arrays must be dense, equal in length and no longer than INT32_MAX. Validate inputs before calling generated code. The sample checker performs these checks. Generated functions check array lengths. An embedding must enforce its own runtime quotas.
- Generated folds take one pass and O(1) auxiliary space in the array length. Rust uses borrowed slices. C++20 uses const spans. No intermediate mapped vector is built. Arithmetic and temporary storage are bounded by program size. The JavaScript SDK and host are separate from the native code.
- `packTrits` is optional binary data transport. Each byte holds up to five trits as little-endian base-3 digits (trit + 1). A final partial byte has zero high digits. Carry count separately. Values 243–255 and nonzero padding are rejected. This format is independent of wire text, tokenizer IDs and CVNSS.
- Sigil export accepts one scalar stage with literals, arguments, d, r, +, -, *, ~, & and ^. It generates a v1 leaf with 4-byte integers. Its contract hash serialization assumes the original 64-bit compiler host. Unsupported constructs fail explicitly.
