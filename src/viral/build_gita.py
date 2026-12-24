import json, glob, html, sys
sys.path.insert(0, '/home/claude/gitagen-site/src/viral')
from head import head, pre

CSS = """
main{max-width:760px;margin:0 auto;padding:0 22px}
h1{font-family:Tiro,serif;font-weight:400;font-size:clamp(32px,8vw,48px);line-height:1.1;margin-top:6px}
.sub{margin-top:10px;font-size:17px;line-height:1.55;color:rgba(255,255,255,.8)}
.toc{display:flex;flex-wrap:wrap;gap:8px;margin:22px 0 8px}
.toc a{font-size:14px;text-decoration:none;padding:8px 12px;border-radius:999px;background:rgba(255,255,255,.08)}
.toc a:hover{background:rgba(255,255,255,.16)}
section{margin-top:40px}
h2{font-family:Tiro,serif;font-weight:400;font-size:26px;line-height:1.2}
h2 small{display:block;font-family:Hanken,system-ui,sans-serif;font-size:14px;color:#E2B25A;margin-bottom:4px}
ol{list-style:none;margin-top:14px;border-top:1px solid rgba(255,255,255,.1)}
li a{display:flex;gap:14px;padding:12px 2px;border-bottom:1px solid rgba(255,255,255,.1);text-decoration:none;line-height:1.45;font-size:15px;color:rgba(255,255,255,.88)}
li a:hover{background:rgba(255,255,255,.04)}
li b{flex:0 0 42px;font-weight:600;color:#E2B25A}
"""

chapters = []
for f in sorted(glob.glob('/home/claude/gitagen-app/content/en/ch*.json')):
    d = json.load(open(f))
    vs = sorted(d['verses'].items(), key=lambda kv: int(kv[0].split('.')[1]))
    chapters.append((d['chapter'], d['title'], d.get('sanskritTitle', ''), vs))

def short(t, n=14):
    w = t.split()
    return ' '.join(w[:n]) + ('…' if len(w) > n else '')

body = []
for ch, title, sa, vs in chapters:
    items = ''.join(f'<li><a href="/v/{k.replace(".", "-")}"><b>{k}</b><span>{html.escape(short(v["en"]))}</span></a></li>' for k, v in vs)
    body.append(f'<section id="ch{ch}"><h2><small>Chapter {ch} · {html.escape(sa)}</small>{html.escape(title)}</h2><ol>{items}</ol></section>')
toc = ''.join(f'<a href="#ch{ch}">{ch}. {html.escape(t)}</a>' for ch, t, _, _ in chapters)
total = sum(len(v) for *_, v in chapters)
ld = {"@context": "https://schema.org", "@type": "Book", "name": "Bhagavad Gita in plain English", "url": "https://gitagen.com/gita",
      "inLanguage": "en", "publisher": {"@type": "Organization", "name": "Gita Gen", "url": "https://gitagen.com/"}}
page = head('Bhagavad Gita in plain English: all 700 verses · Gita Gen',
            'Read all 18 chapters and 700 verses of the Bhagavad Gita in plain, modern English, each with the Sanskrit and what it means.',
            '/gita', 'og-chariot.jpg', CSS) + f"""
<script type="application/ld+json">{json.dumps(ld)}</script>
<div class="top"><a class="logo" href="/"><b>गी</b>Gita Gen</a><a href="/play" style="font-size:14px;color:#E2B25A">Play Real or Fake Gita?</a></div>
<main><h1>The Bhagavad Gita in plain English</h1>
<p class="sub">All 18 chapters and {total} verses, in modern English you can actually read, each with the Sanskrit and a short note on what it means. Tap any verse.</p>
<nav class="toc" aria-label="Chapters">{toc}</nav>
{''.join(body)}
{pre('gita')}</main>
<p class="foot">Plain English by Gita Gen. A draft under scholar review.</p></body></html>"""
open('/home/claude/gitagen-site/gita.html', 'w').write(page)
print('wrote gita.html', len(page), total)
