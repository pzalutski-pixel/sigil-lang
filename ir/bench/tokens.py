"""Default to tiktoken. Optional offline ASCII-only BPE using the pinned rank files."""
import base64
import functools
import hashlib
import json
import pathlib
import re
import sys

# ASCII specialization of tiktoken_ext/openai_public.py. For non-ASCII use tiktoken.
HASHES = {
    "cl100k_base": "223921b76ee99bde995b7ff738513eef100fb51d18c93597a113bcffe865b2a7",
    "o200k_base": "446a9538cb6c348e3516120d7c08b09f57c36495e2acfffe59a5bf8b0cfb1a2d",
}
WORD = r"(?i:'s|'t|'re|'ve|'m|'ll|'d)?"
PATTERNS = {
    "cl100k_base": r"'(?i:[sdmt]|ll|ve|re)|[^\r\na-zA-Z0-9]?+[a-zA-Z]++|[0-9]{1,3}+| ?[^\sa-zA-Z0-9]++[\r\n]*+|\s++$|\s*[\r\n]|\s+(?!\S)|\s",
    "o200k_base": r"[^\r\na-zA-Z0-9]?[A-Z]*[a-z]+" + WORD
    + r"|[^\r\na-zA-Z0-9]?[A-Z]+[a-z]*" + WORD
    + r"|[0-9]{1,3}| ?[^\sa-zA-Z0-9]+[\r\n/]*|\s*[\r\n]+|\s+(?!\S)|\s+",
}


def offline(name, folder):
    data = (pathlib.Path(folder) / (name + ".tiktoken")).read_bytes()
    if hashlib.sha256(data).hexdigest() != HASHES[name]:
        raise ValueError("Rank file mismatch")
    ranks = {base64.b64decode(k): int(v) for k, v in (line.split() for line in data.splitlines())}
    regex = re.compile(PATTERNS[name], re.ASCII)

    @functools.lru_cache(None)
    def count_piece(s):
        pieces = [ch.encode("ascii") for ch in s]
        while len(pieces) > 1:
            rank, index = min((ranks.get(a+b, 10**9), i)
                              for i, (a, b) in enumerate(zip(pieces, pieces[1:])))
            if rank == 10**9:
                break
            pieces[index:index+2] = [pieces[index] + pieces[index+1]]
        return len(pieces)

    def count(s):
        chunks = regex.findall(s)
        if not s.isascii() or "".join(chunks) != s:
            raise ValueError("Only ASCII accepted by offline counter")
        return sum(map(count_piece, chunks))

    return count


def measure(name, samples):
    if len(sys.argv) == 3 and sys.argv[1] == "--ranks":
        counter = offline(name, sys.argv[2])
    else:
        import tiktoken
        enc = tiktoken.get_encoding(name)
        counter = lambda s: len(enc.encode_ordinary(s))
    return {k: counter(s) for k, s in samples.items()}


if __name__ == "__main__":
    samples = json.load(sys.stdin)
    print(json.dumps({name: measure(name, samples) for name in HASHES}))
