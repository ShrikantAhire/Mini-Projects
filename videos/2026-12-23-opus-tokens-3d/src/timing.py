"""Shot times, voice start times and caption words, shared by picture and sound."""
import os, json, re, math
HERE = os.path.dirname(os.path.abspath(__file__)); W = os.environ['WORK']
SHOTS = dict(flood=(0, 3.8), ratio=(3.8, 8.6), clear=(8.6, 13.2), press=(13.2, 18.7), dial=(18.7, 21.2), price=(21.2, 24.6), end=(24.6, 28))
VO = [.12, 3.9, 8.75, 13.3, 18.85, 24.75]
words = lambda n: json.load(open(f'{W}/vo{n}.json'))
norm = lambda s: re.sub(r'\W', '', s.lower())
def at(n, w, last=0):
    c = [x[0] for x in words(n) if norm(x[2]) == w]; return VO[n-1]+c[-1 if last else 0]
def caps():
    out = []
    for n, l in enumerate(open(f'{HERE}/vo.txt').read().split('\n')[:6], 1):
        ws = words(n); toks = l.split(); assert len(ws) == len(toks), (n, len(ws), len(toks), [x[2] for x in ws]); q = []
        for w, k in zip(ws, toks):
            if q and q[-1][1] == '/': q[-1] = (q[-1][0], '/'+k, VO[n-1]+w[0]+w[1])
            else: q.append((VO[n-1]+w[0], '/' if k == 'slash' else k, VO[n-1]+w[0]+w[1]))
        cl = [[]]
        for x in q:
            cl[-1].append(x)
            if x[1][-1] in '.,?': cl.append([])
        for c in filter(None, cl):
            tot = len(' '.join(w[1] for w in c)); m = math.ceil(tot/23); cur = []; acc = done = 0
            for w in c:
                if cur and done < m-1 and acc+len(w[1])/2 > tot*(done+1)/m: out.append([cur[0][0], cur[-1][2]+.25, cur]); cur = []; done += 1
                cur.append(w); acc += len(w[1])+1
            out.append([cur[0][0], cur[-1][2]+.25, cur])
    for a, b in zip(out, out[1:]): a[1] = min(a[1], b[0]-.01)
    return out
if __name__ == '__main__':
    print({k: round(at(*v), 2) for k, v in dict(clear=(3, 'clear'), goes=(3, 'goes'), files=(3, 'files'), compact=(4, 'compact'), squeezes=(4, 'squeezes'), short=(4, 'short'), down=(5, 'down'), five=(5, 'five')).items()}); print([' '.join(w[1] for w in c[2]) for c in caps()])
