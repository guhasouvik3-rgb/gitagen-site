import json, sys
sys.path.insert(0, '/home/claude/gitagen-site/src/viral')
from head import head, pre
from data import game

CSS = """
body{background:radial-gradient(120% 70% at 50% 0%,#24305a 0%,#131A2E 60%)}
main{max-width:600px;margin:0 auto;padding:0 20px}
h1{font-family:Tiro,serif;font-weight:400;font-size:clamp(32px,8.5vw,46px);line-height:1.08;margin-top:8px}
.sub{margin-top:10px;font-size:16px;line-height:1.5;color:rgba(255,255,255,.78)}
.bar{display:flex;gap:8px;margin:22px 0 14px}
.bar i{flex:1;height:6px;border-radius:3px;background:rgba(255,255,255,.14)}
.bar i.ok{background:#3FA37A}.bar i.no{background:#D2694F}.bar i.now{background:#E2B25A}
.q{min-height:230px;padding:26px 22px;border-radius:20px;background:rgba(255,255,255,.07);display:flex;flex-direction:column;justify-content:center}
.q .n{font-size:13px;font-weight:600;color:#E2B25A;margin-bottom:12px}
.q blockquote{font-family:Tiro,serif;font-size:clamp(22px,5.6vw,28px);line-height:1.35}
.pick{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:16px}
.pick .btn{padding:18px;font-size:18px}
.pick .real{background:#1D6560}.pick .fake{background:#7A3B30}
.res{margin-top:16px;padding:18px 20px;border-radius:16px;background:rgba(255,255,255,.06);display:none}
.res.on{display:block}
.res b{display:block;font-size:18px;margin-bottom:6px}
.res .ok{color:#7FD4AE}.res .no{color:#F0A08C}
.res p{font-size:15px;line-height:1.55;color:rgba(255,255,255,.85)}
.res .v{margin-top:10px;font-family:Tiro,serif;font-size:17px;line-height:1.45;color:#fff}
.res a{color:#E2B25A}
.res .btn{margin-top:14px;width:100%}
.end{display:none;text-align:center;padding:10px 0}
.end.on{display:block}
.score{font-family:Tiro,serif;font-size:64px;line-height:1;margin:10px 0 4px}
.grid{font-size:28px;letter-spacing:4px;margin:8px 0 6px}
.end .acts{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:16px}
.next{font-size:14px;color:rgba(255,255,255,.6);margin-top:12px}
"""

JS = r"""
const D = __DATA__;
const $=(s)=>document.querySelector(s);
const START=Date.UTC(2026,11,24);
const today=new Date(); const dayN=Math.floor((Date.UTC(today.getFullYear(),today.getMonth(),today.getDate())-START)/864e5)+1;
const N=Math.max(1,dayN);
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function shuffle(a,r){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const r=rng(N*7919);
const nFake=2+Math.floor(r()*2);
const reals=shuffle(D.real,r).slice(0,5-nFake).map(([ref,t])=>({real:true,text:t,ref}));
const pops=shuffle(D.pop,r), ours=shuffle(D.ours,r);
const fakes=[]; for(let i=0;i<nFake;i++){const src=i===0?pops:ours; const [t,ref,vt]=src[i===0?0:i-1]; fakes.push({real:false,pop:i===0,text:t,ref,vt})}
const Q=shuffle(reals.concat(fakes),r);
let i=0; const marks=[];
const store=(()=>{try{const k='rof-'+N;return{get:()=>JSON.parse(localStorage.getItem(k)||'null'),set:(v)=>localStorage.setItem(k,JSON.stringify(v))}}catch(e){return{get:()=>null,set:()=>{}}}})();
function bar(){$('#bar').innerHTML=Q.map((_,k)=>`<i class="${k<marks.length?(marks[k]?'ok':'no'):k===i?'now':''}"></i>`).join('')}
function show(){bar();const q=Q[i];$('#num').textContent=`Quote ${i+1} of 5`;$('#quote').textContent='\u201C'+q.text+'\u201D';$('#res').classList.remove('on');$('#pick').style.display='grid'}
function link(ref){return `<a href="/v/${ref.replace('.','-')}">Bhagavad Gita ${ref}</a>`}
function answer(saidReal){const q=Q[i],ok=saidReal===q.real;marks.push(ok);$('#pick').style.display='none';
  let h=`<b class="${ok?'ok':'no'}">${ok?'Correct.':'Not quite.'} ${q.real?'It\u2019s real.':'It\u2019s fake.'}</b>`;
  if(q.real)h+=`<p>This is ${link(q.ref)}, in Gita Gen\u2019s plain English.</p>`;
  else if(q.pop)h+=`<p>This line is shared everywhere as the Gita, but it isn\u2019t in any of the 700 verses. It comes from a popular \u201CGita Saar\u201D poster. The closest real verse is ${link(q.ref)}:</p><p class="v">\u201C${q.vt}\u201D</p>`;
  else h+=`<p>We wrote this one to test you. It sounds wise, but it\u2019s not in the Gita. The closest real verse is ${link(q.ref)}:</p><p class="v">\u201C${q.vt}\u201D</p>`;
  h+=`<button class="btn gold" id="nx" type="button">${i<4?'Next quote':'See my score'}</button>`;
  $('#res').innerHTML=h;$('#res').classList.add('on');bar();ph('rof_answer',{day:N,correct:ok,real:q.real});
  $('#nx').addEventListener('click',()=>{i++;if(i<5)show();else finish()});$('#nx').focus()}
function grid(){return marks.map(m=>m?'\uD83D\uDFE9':'\uD83D\uDFE5').join('')}
function text(){const s=marks.filter(Boolean).length;return `Real or Fake Gita? #${N}\n\uD83E\uDE94 ${s}/5\n${grid()}\ngitagen.com/play`}
function finish(){store.set(marks);$('#game').style.display='none';const s=marks.filter(Boolean).length;
  $('#score').textContent=s+'/5';$('#grid').textContent=grid();
  $('#verdict').textContent=['Krishna is concerned.','The internet got you.','Halfway to the chariot.','Sharp. Arjuna would ask you questions.','Nearly flawless.','Flawless. You know your Gita.'][s];
  $('#end').classList.add('on');ph('rof_done',{day:N,score:s})}
$('#yes').addEventListener('click',()=>answer(true));$('#no').addEventListener('click',()=>answer(false));
$('#share').addEventListener('click',async()=>{const t=text();try{if(navigator.share){await navigator.share({text:t});ph('rof_share',{how:'native'});return}}catch(e){if(e.name==='AbortError')return}
  try{await navigator.clipboard.writeText(t);$('#share').textContent='Copied. Paste it anywhere';ph('rof_share',{how:'copy'})}catch(e){}});
$('#day').textContent='#'+N;
const done=store.get(); if(done&&done.length===5){marks.push(...done);finish()} else show();
"""

d = game()
html = head('Real or Fake Gita? A daily quote game · Gita Gen',
            'Five quotes a day. Some are really from the Bhagavad Gita, some are fakes the internet loves. Can you tell? A new game every day.',
            '/play', 'og-play.jpg', CSS) + f"""
<div class="top"><a class="logo" href="/"><b>गी</b>Gita Gen</a><span style="font-size:14px;color:rgba(255,255,255,.6)" id="day"></span></div>
<main>
<h1>Real or Fake Gita?</h1>
<p class="sub">Five quotes. Some are really from the Bhagavad Gita. Some are fakes the internet keeps sharing. New quotes every day.</p>
<div id="game"><div class="bar" id="bar" aria-hidden="true"></div>
<div class="q" aria-live="polite"><span class="n" id="num"></span><blockquote id="quote"></blockquote></div>
<div class="pick" id="pick"><button class="btn real" id="yes" type="button">Real</button><button class="btn fake" id="no" type="button">Fake</button></div>
<div class="res" id="res" aria-live="polite"></div></div>
<section class="end" id="end" aria-live="polite"><p class="score" id="score"></p><p class="grid" id="grid" aria-hidden="true"></p><p id="verdict" style="font-size:18px"></p>
<div class="acts"><button class="btn gold" id="share" type="button">Share my score</button><a class="btn ghost" href="/2027">Get your 2027 verse</a></div>
<p class="next">New quotes tomorrow. Real verses are from Gita Gen&rsquo;s own plain-English translation.</p></section>
{pre('play')}
</main>
<p class="foot">Gita Gen. Quotes marked fake are either popular misquotes or lines we wrote to test you.</p>
<script>{JS.replace('__DATA__', json.dumps(d, ensure_ascii=False))}</script>
</body></html>"""
open('/home/claude/gitagen-site/play.html', 'w').write(html)
print('wrote play.html', len(html))
