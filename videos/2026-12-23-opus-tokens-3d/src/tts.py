import certifi; certifi.where=lambda:'/root/.ccr/ca-bundle.crt'
import edge_tts,asyncio,json
L=[l.strip() for l in open('vo.txt') if l.strip()]
async def one(i,l):
    c=edge_tts.Communicate(l,'en-US-BrianNeural',rate='+6%',boundary='WordBoundary',proxy=__import__('os').environ.get('HTTPS_PROXY'))
    w=[]
    with open(f'vo{i}.mp3','wb') as f:
        async for ch in c.stream():
            if ch['type']=='audio': f.write(ch['data'])
            elif 'offset' in ch: w.append([ch['offset']/1e7,ch['duration']/1e7,ch['text']])
    json.dump(w,open(f'vo{i}.json','w')); print(i,w[-1])
async def m(): await asyncio.gather(*[one(i+1,l) for i,l in enumerate(L)])
asyncio.run(m())
