"""ispc cannot use a name inside the same declaration list that introduces it, so split lists into single declarations."""
import re, sys
T = r'(?:(?:uniform|static|const|unsigned|varying)\s+)*(?:float|int|bool|v2|v3|Tex8|Wav|Aff)\b(?!\s*<)'
def top_split(s):
    out, d, cur = [], 0, ''
    for ch in s:
        if ch in '([{': d += 1
        if ch in ')]}': d -= 1
        if ch == ',' and d == 0: out.append(cur); cur = ''
        else: cur += ch
    out.append(cur); return out
def conv(src):
    pat = re.compile(r'(?P<pre>^|[;{})]\s*|\n\s*)(?P<t>' + T + r')\s+(?P<body>[A-Za-z_][^;]*);')
    i = 0; res = ''
    while True:
        m = pat.search(src, i)
        if not m: return res + src[i:]
        body = m.group('body')
        # a function definition or a for header is not a declaration list
        depth = 0; ok = True
        for ch in body:
            if ch in '({[': depth += 1
            if ch in ')}]': depth -= 1
            if depth < 0: ok = False; break
        head = src[max(0, m.start() - 12):m.start('t')]
        if not ok or depth != 0 or re.match(r'[A-Za-z_]\w*\s*\(', body) or re.search(r'for\s*\($', head.strip() + ('' if not head.strip().endswith('(') else '')) :
            res += src[i:m.end('t')]; i = m.end('t'); continue
        parts = top_split(body)
        res += src[i:m.start('t')] + ' '.join(m.group('t') + ' ' + p.strip() + ';' for p in parts); i = m.end()
        res = res[:-1]; i -= 1   # keep the last ';' available as the next statement's prefix
open(sys.argv[2], 'w').write(conv(open(sys.argv[1]).read()))
