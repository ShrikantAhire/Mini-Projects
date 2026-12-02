"""Estimate word timings (option 2: no Whisper). Each clause has measured start/end times
(from silencedetect on the source VO); words inside a clause are spread by spoken length."""
import json, re, sys

# (timeline start, end, text, key words) per clause
CLAUSES = [
    (0.10, 3.28, "This broker charges zero rupees to buy shares.", ["zero"]),
    (3.50, 7.51, "Yet in one year, it made about ₹4,700 crore in profit.", ["profit"]),
    (7.80, 10.98, "So how does a company that charges nothing make that much?", ["nothing"]),
    (11.25, 13.62, "Big brokers took a slice of every trade.", ["slice"]),
    (14.07, 15.93, "The more you traded, the more they took.", []),
    (16.20, 18.05, "A flat twenty rupees a trade.", ["twenty", "rupees"]),
    (18.50, 19.96, "And from 2015,", []),
    (20.17, 22.15, "buying shares to keep costs nothing.", ["nothing"]),
    (22.40, 24.45, "It earns a little from millions of people,", ["millions"]),
    (24.82, 26.29, "instead of a lot from a few.", []),
    (26.55, 29.69, "By 2019, it was India's biggest broker.", ["biggest"]),
]
# How long each written token takes to say, in letters
SPOKEN = {"₹4,700": "four thousand seven hundred", "2015": "twenty fifteen", "2019": "twenty nineteen"}
MAX_WORDS = 4

def weight(tok):
    w = re.sub(r"[^\w₹,]", "", tok)
    return len(SPOKEN.get(w, w)) + 2

words, pages = [], []
for s, e, text, keys in CLAUSES:
    toks = text.split()
    ws = [weight(t) for t in toks]
    span, acc = e - s, 0.0
    clause_idx = []
    for t, w in zip(toks, ws):
        ws0 = s + span * acc / sum(ws); acc += w
        clean = re.sub(r"[^\w]", "", t).lower()
        words.append({"text": t, "start": round(ws0, 3), "end": round(s + span * acc / sum(ws), 3),
                      "key": clean in keys})
        clause_idx.append(len(words) - 1)
    # split the clause into pages of at most MAX_WORDS, balanced
    n = len(clause_idx); k = -(-n // MAX_WORDS); size = -(-n // k)
    for i in range(0, n, size):
        idx = clause_idx[i:i + size]
        pages.append({"words": idx, "start": words[idx[0]]["start"], "end": words[idx[-1]]["end"]})

# each page holds until the next page starts (max 0.6 s after its last word)
for a, b in zip(pages, pages[1:]):
    a["hold"] = round(min(b["start"], a["end"] + 0.6), 3)
pages[-1]["hold"] = 30.0
json.dump({"words": words, "pages": pages}, open(sys.argv[1], "w"), ensure_ascii=False, indent=1)
print(len(words), "words,", len(pages), "pages")
