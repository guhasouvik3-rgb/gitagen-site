import json, sys
sys.path.insert(0, '/home/claude/gitagen-site/src/viral')
from head import head, APP
from data import card

CSS = """
html{overflow-x:hidden}
body{background:#0C1024;min-height:100svh;position:relative;overflow-x:hidden}
.wrap>*{min-width:0}
body::before{content:"";position:fixed;inset:0;pointer-events:none;
 background:radial-gradient(60% 55% at 78% 30%,rgba(226,178,90,.16),transparent 70%),radial-gradient(50% 50% at 10% 90%,rgba(29,101,96,.18),transparent 70%)}
body::after{content:"";position:fixed;inset:0;pointer-events:none;opacity:.05;
 background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
.top{position:relative;z-index:2;max-width:1160px;margin:0 auto;padding:28px 32px}
.wrap{position:relative;z-index:1;max-width:1160px;margin:0 auto;padding:24px 32px 40px;display:grid;grid-template-columns:1.05fr .95fr;gap:72px;align-items:center;min-height:calc(100svh - 190px)}
.copy{max-width:520px}
.num{font-family:Tiro,serif;font-size:15px;letter-spacing:.32em;color:#E2B25A;display:flex;align-items:center;gap:14px}
.num::after{content:"";width:56px;height:1px;background:linear-gradient(90deg,#E2B25A,transparent)}
h1{font-family:Tiro,serif;font-weight:400;font-size:clamp(44px,6vw,76px);line-height:1.02;letter-spacing:-.02em;margin-top:22px}
.lede{margin-top:22px;font-size:18px;line-height:1.6;color:rgba(255,255,255,.72);max-width:440px}
.field{margin-top:36px;display:flex;align-items:center;gap:6px;padding:6px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(226,178,90,.32);box-shadow:inset 0 1px 0 rgba(255,255,255,.05);max-width:460px;transition:border-color .2s}
.field:focus-within{border-color:#E2B25A}
.field input{flex:1;min-width:0;background:none;border:0;outline:none;color:#fff;font:400 18px Hanken,system-ui,sans-serif;padding:12px 18px}
.field input::placeholder{color:rgba(255,255,255,.42)}
.field .btn{padding:14px 22px;white-space:nowrap}
.btn.gold{background:linear-gradient(180deg,#EBC173,#D9A548);color:#1A1405;box-shadow:0 6px 20px rgba(226,178,90,.25)}
.note{margin-top:14px;font-size:13px;color:rgba(255,255,255,.45)}
.stage{position:relative;display:flex;flex-direction:column;align-items:center}
.frame{position:relative;width:min(380px,100%);aspect-ratio:9/16;border-radius:26px;padding:6px;background:linear-gradient(160deg,rgba(226,178,90,.5),rgba(255,255,255,.06) 45%,rgba(226,178,90,.3));box-shadow:0 40px 90px rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.04)}
canvas{display:block;width:100%;height:100%;border-radius:19px;background:#111733}
.glow{position:absolute;inset:12% 0 auto;height:70%;background:radial-gradient(closest-side,rgba(226,178,90,.22),transparent);filter:blur(30px);z-index:-1}
.acts{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:26px;opacity:.35;pointer-events:none;transition:opacity .3s}
.acts.on{opacity:1;pointer-events:auto}
.btn.line{background:transparent;border:1px solid rgba(255,255,255,.22);color:#fff;padding:13px 20px}
.read{margin-top:14px;font-size:14px;color:#E2B25A;text-decoration:none;min-height:20px}
.read:hover{text-decoration:underline}
.strip{position:relative;z-index:1;max-width:1160px;margin:0 auto;padding:0 32px}
.strip div{display:flex;align-items:center;justify-content:space-between;gap:24px;flex-wrap:wrap;padding:22px 0;border-top:1px solid rgba(255,255,255,.08)}
.strip p{font-size:15px;color:rgba(255,255,255,.7);line-height:1.5}
.strip p b{font-family:Tiro,serif;font-weight:400;font-size:19px;color:#fff;display:block}
.strip img{height:46px;display:block}
.foot{position:relative;z-index:1}
@media (max-width:860px){
 .top{padding:22px}
 .wrap{grid-template-columns:1fr;gap:40px;padding:8px 22px 32px;min-height:0}
 .copy{max-width:none}
 h1{font-size:clamp(40px,11vw,56px)}
 .lede{font-size:17px}
 .frame{width:min(310px,82vw)}
 .strip{padding:0 22px}.strip div{justify-content:center;text-align:center}
}
"""

BGS = ['sankalpa-himalayas', 'hero-ghats', 'hero-chariot-end', 'm-night', 'm-roots', 'story-07', 'story-05']

JS = r"""
const VERSES = __DATA__, BGS = __BGS__;
const $ = (s) => document.querySelector(s);
function hash(s){let h=2166136261;for(const c of s){h^=c.codePointAt(0);h=Math.imul(h,16777619)}return h>>>0}
function wrap(ctx,text,max){const w=text.split(' '),lines=[];let l='';for(const x of w){const t=l?l+' '+x:x;if(ctx.measureText(t).width>max&&l){lines.push(l);l=x}else l=t}if(l)lines.push(l);return lines}
const imgs={};function img(n){return imgs[n]||(imgs[n]=new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=no;i.src='/img/'+n+'.webp'}))}
let current=null;
async function draw(name){
  const clean=name.trim().slice(0,28);
  const h=hash((clean.toLowerCase()||'friend')+'|2027');
  const [ref,text]=VERSES[h%VERSES.length]; const bg=BGS[(h>>>8)%BGS.length];
  try{await Promise.race([Promise.all([document.fonts.load('40px Tiro'),document.fonts.load('600 30px Hanken')]),new Promise(r=>setTimeout(r,2500))])}catch(e){}
  const c=$('#card'),x=c.getContext('2d'),W=1080,H=1920; const im=await img(bg);
  const s=Math.max(W/im.width,H/im.height),iw=im.width*s,ih=im.height*s; x.drawImage(im,(W-iw)/2,(H-ih)/2,iw,ih);
  const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(9,12,28,.72)');g.addColorStop(.28,'rgba(9,12,28,.30)');g.addColorStop(.5,'rgba(9,12,28,.80)');g.addColorStop(1,'rgba(9,12,28,.97)');x.fillStyle=g;x.fillRect(0,0,W,H);
  x.strokeStyle='rgba(226,178,90,.55)';x.lineWidth=2;x.strokeRect(48,48,W-96,H-96);
  x.textAlign='center';
  x.fillStyle='#E2B25A';x.font='600 34px Hanken';
  const label=(clean?('A VERSE FOR '+clean.toUpperCase()):'A VERSE FOR YOU');
  x.save();x.letterSpacing='8px';x.fillText(label,W/2,190);x.restore();
  x.fillStyle='#fff';x.font='150px Tiro';x.fillText('2027',W/2,350);
  x.fillStyle='#E2B25A';x.fillRect(W/2-40,410,80,2);
  let size=66,lines;for(;size>=40;size-=2){x.font=size+'px Tiro';lines=wrap(x,'\u201C'+text+'\u201D',840);if(lines.length*size*1.32<740)break}
  const lh=size*1.32; let y=1190-(lines.length*lh)/2+size*0.4; x.fillStyle='#fff';
  for(const l of lines){x.fillText(l,W/2,y);y+=lh}
  x.fillStyle='rgba(255,255,255,.75)';x.font='italic 40px Tiro';x.fillText('Bhagavad Gita '+ref,W/2,y+50);
  x.fillStyle='#E2B25A';x.font='56px Tiro';x.fillText('\u0917\u0940  Gita Gen',W/2,1700);
  x.fillStyle='rgba(255,255,255,.7)';x.font='34px Hanken';x.fillText('gitagen.com/2027',W/2,1760);
  current={ref,name:clean};
  $('#read').href='/v/'+ref.replace('.','-'); $('#read').textContent='Read Gita '+ref+' and what it means \u2192';
}
function blob(){return new Promise(r=>$('#card').toBlob(r,'image/png'))}
$('#go').addEventListener('submit',async(e)=>{e.preventDefault();await draw($('#name').value);$('#acts').classList.add('on');ph('verse2027_made',{ref:current.ref,named:!!current.name});if(innerWidth<860)$('#stage').scrollIntoView({behavior:'smooth',block:'center'})});
$('#share').addEventListener('click',async()=>{const b=await blob();const f=new File([b],'my-gita-verse-2027.png',{type:'image/png'});
  const data={files:[f],title:'My Gita verse for 2027',text:'My Gita verse for 2027 is '+current.ref+'. Get yours: https://gitagen.com/2027'};
  try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share(data);ph('verse2027_share',{how:'native'});return}}catch(e){if(e.name==='AbortError')return}
  dl(b);ph('verse2027_share',{how:'download'})});
$('#save').addEventListener('click',async()=>{dl(await blob());ph('verse2027_share',{how:'save'})});
function dl(b){const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='my-gita-verse-2027.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
$('#copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText('My Gita verse for 2027 is '+current.ref+'. Get yours: https://gitagen.com/2027');$('#copy').textContent='Link copied';ph('verse2027_share',{how:'copy'})}catch(e){}});
draw('');
"""

html = head('Your Gita verse for 2027 · Gita Gen',
            'Type your name and get one verse from the Bhagavad Gita to carry into 2027, in plain English, as a card to share.',
            '/2027', 'og-2027.jpg', CSS) + f"""
<header class="top"><a class="logo" href="/"><b>गी</b>Gita Gen</a></header>
<main class="wrap">
<section class="copy">
<p class="num">२०२७</p>
<h1>Your Gita verse for 2027</h1>
<p class="lede">Type your name and receive one verse from the Bhagavad Gita to carry into the new year, in plain English, ready for your Story.</p>
<form class="field" id="go"><label for="name" style="position:absolute;left:-9999px">Your first name</label>
<input id="name" maxlength="28" autocomplete="given-name" placeholder="Your name"><button class="btn gold" type="submit">Reveal my verse</button></form>
<p class="note">Each name opens one of {len(card())} verses. Your name stays on your phone.</p>
</section>
<section class="stage" id="stage" aria-live="polite">
<div class="glow" aria-hidden="true"></div>
<div class="frame"><canvas id="card" width="1080" height="1920" role="img" aria-label="Your verse card"></canvas></div>
<div class="acts" id="acts"><button class="btn gold" id="share" type="button">Share to Story</button><button class="btn line" id="save" type="button">Save image</button><button class="btn line" id="copy" type="button">Copy link</button></div>
<a class="read" id="read" href="/gita"></a>
</section>
</main>
<section class="strip"><div><p><b>All 700 verses, in plain English.</b>With the Sanskrit, painted stories and comics. Out on iPhone 14 January.</p>
<a href="{APP}" onclick="ph('preorder_click',{{place:'2027'}})"><img src="/img/badge-preorder-app-store.svg" alt="Pre-order on the App Store" width="150" height="46"></a></div></section>
<p class="foot">Plain English by Gita Gen. Paintings made with AI image tools.</p>
<script>{JS.replace('__DATA__', json.dumps(card(), ensure_ascii=False)).replace('__BGS__', json.dumps(BGS))}</script>
</body></html>"""
open('/home/claude/gitagen-site/2027.html', 'w').write(html)
print('wrote 2027.html', len(html))
