import json, datetime
T = {'2.47':'Krishna on overthinking and letting go of results','4.29':'breathwork in the Gita','2.37':'Krishna on facing your fear',
 '5.21':'finding happiness within','6.23':'what yoga really means','18.47':'following your own path','2.48':'what yoga really means',
 '3.35':'stop comparing yourself','6.34–35':'how to control your mind','5.27':'Gita meditation for beginners','3.37':'Krishna on anger and desire',
 '6.16':'yoga and balance','3.21':'leading by example','2.23':'the soul in the Gita','6.17':'Krishna on sleep and balance',
 '16.21':'the three gates of hell','6.11':'how to meditate, from the Gita','2.38':'staying calm in success and failure',
 '3.27':'Krishna on ego','2.56':'how to stay unbothered','2.22':'the soul and rebirth','9.26':'Krishna on devotion',
 '6.5':'your mind is your best friend or worst enemy','2.40':'no effort is ever wasted','2.71':'Krishna on letting go',
 '2.3':'Krishna on courage','6.34':'how to control your mind','3.8':'Krishna on doing your work','7.8':'Krishna in nature',
 '12.13':'who Krishna loves','2.14':'this too shall pass, in the Gita','6.35':'how to control your mind','6.26':'how to stop overthinking',
 '12.15':'how to stay unbothered'}
now = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(minutes=30)
p = '/home/claude/gitagen-site/social/w2/schedule.json'; d = json.load(open(p)); changed = []
for x in d:
    if datetime.datetime.fromisoformat(x['utc'].replace('Z', '+00:00')) <= now: continue
    v = x['verse']
    if v == 'in video':
        topic = 'Bhagavad Gita in plain English for beginners'
        old = None
    else:
        topic = T[v]; old = f'Bhagavad Gita {v}, in plain English.'
    new = f'Bhagavad Gita {v} meaning: {topic}, in plain English.' if old else None
    for k in ('caption', 'threads_text', 'yt_desc'):
        s = x[k]
        if old and old in s: s = s.replace(old, new, 1)
        if '#gitagen' in s and '#bhagavadgitainenglish' not in s: s = s.replace('#gitagen', '#bhagavadgitainenglish #gitagen', 1)
        x[k] = s
    hook = x['caption'].split('\n')[0]
    x['yt_title'] = (f"{topic[0].upper()+topic[1:]} | Bhagavad Gita {v} meaning #shorts" if old else f"{hook} | Bhagavad Gita in English #shorts")[:100]
    changed.append(x['n'])
json.dump(d, open(p, 'w'), ensure_ascii=False, indent=1)
print('changed', changed)
print(d[29]['caption']); print(d[29]['yt_title']); print(d[31]['yt_title'])
