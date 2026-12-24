import json, sys
sys.path.insert(0, '/home/claude/gitagen-site/src/viral')
from head import head, pre
from data import card

CSS = """
.hero{min-height:52svh;background:linear-gradient(180deg,rgba(19,26,46,.25),rgba(19,26,46,.65) 55%,#131A2E),url(/img/hero-ghats.webp) center 35%/cover;display:flex;flex-direction:column}
.intro{margin-top:auto;padding:0 22px 26px;max-width:620px;width:100%;align-self:center}
h1{font-family:Tiro,serif;font-weight:400;font-size:clamp(34px,9vw,52px);line-height:1.08;letter-spacing:-.01em}
.intro p{margin-top:12px;font-size:17px;line-height:1.5;color:rgba(255,255,255,.85)}
.form{max-width:620px;margin:0 auto;padding:6px 22px 0;display:flex;gap:10px;flex-wrap:wrap}
.form input{flex:1 1 220px;min-width:0;font:400 18px Hanken,system-ui,sans-serif;color:#fff;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.22);border-radius:999px;padding:15px 20px}
.form input::placeholder{color:rgba(255,255,255,.5)}
.form .btn{flex:0 0 auto}
.out{max-width:620px;margin:26px auto 0;padding:0 22px;display:none}
.out.on{display:block}
canvas{display:block;width:100%;max-width:360px;height:auto;margin:0 auto;border-radius:18px;box-shadow:0 18px 50px rgba(0,0,0,.45)}
.acts{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin-top:18px}
.read{display:block;text-align:center;margin-top:14px;font-size:15px;color:#E2B25A}
.small{font-size:13px;color:rgba(255,255,255,.55);text-align:center;margin-top:12px}
"""

BGS = ['hero-ghats', 'sankalpa-himalayas', 'hero-chariot-end', 'm-night', 'm-roots', 'story-07', 'story-05']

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
  await document.fonts.load('40px Tiro'); await document.fonts.load('600 30px Hanken');
  const c=$('#card'),x=c.getContext('2d'),W=1080,H=1920; const im=await img(bg);
  const s=Math.max(W/im.width,H/im.height),iw=im.width*s,ih=im.height*s; x.drawImage(im,(W-iw)/2,(H-ih)/2,iw,ih);
  const g=x.createLinearGradient(0,0,0,H);g.addColorStop(0,'rgba(10,14,28,.55)');g.addColorStop(.3,'rgba(10,14,28,.35)');g.addColorStop(.55,'rgba(10,14,28,.82)');g.addColorStop(1,'rgba(10,14,28,.96)');x.fillStyle=g;x.fillRect(0,0,W,H);
  x.textAlign='center';x.fillStyle='#E2B25A';x.font='600 46px Hanken';x.fillText(clean?('A verse for '+clean):'A verse for you',W/2,220);
  x.fillStyle='#fff';x.font='120px Tiro';x.fillText('2027',W/2,360);
  let size=64,lines;for(;size>=40;size-=2){x.font=size+'px Tiro';lines=wrap(x,'\u201C'+text+'\u201D',860);if(lines.length*size*1.3<760)break}
  const lh=size*1.3; let y=1180-(lines.length*lh)/2+size*0.4; x.fillStyle='#fff';
  for(const l of lines){x.fillText(l,W/2,y);y+=lh}
  x.fillStyle='rgba(255,255,255,.78)';x.font='italic 42px Tiro';x.fillText('Bhagavad Gita '+ref,W/2,y+52);
  x.fillStyle='#E2B25A';x.font='54px Tiro';x.fillText('\u0917\u0940  Gita Gen',W/2,1690);
  x.fillStyle='rgba(255,255,255,.8)';x.font='38px Hanken';x.fillText('Get yours at gitagen.com/2027',W/2,1762);
  current={ref,name:clean};
  $('#read').href='/v/'+ref.replace('.','-'); $('#read').textContent='Read Gita '+ref+' and what it means';
  $('#out').classList.add('on');
}
function blob(){return new Promise(r=>$('#card').toBlob(r,'image/png'))}
$('#go').addEventListener('submit',async(e)=>{e.preventDefault();await draw($('#name').value);ph('verse2027_made',{ref:current.ref,named:!!current.name});$('#out').scrollIntoView({behavior:'smooth',block:'start'})});
$('#share').addEventListener('click',async()=>{const b=await blob();const f=new File([b],'my-gita-verse-2027.png',{type:'image/png'});
  const data={files:[f],title:'My Gita verse for 2027',text:'My Gita verse for 2027 is '+current.ref+'. Get yours: https://gitagen.com/2027'};
  try{if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share(data);ph('verse2027_share',{how:'native'});return}}catch(e){if(e.name==='AbortError')return}
  dl(b);ph('verse2027_share',{how:'download'})});
$('#save').addEventListener('click',async()=>{dl(await blob());ph('verse2027_share',{how:'save'})});
function dl(b){const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='my-gita-verse-2027.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000)}
$('#copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText('My Gita verse for 2027 is '+current.ref+'. Get yours: https://gitagen.com/2027');$('#copy').textContent='Link copied';ph('verse2027_share',{how:'copy'})}catch(e){}});
"""

html = head('Your Gita verse for 2027 · Gita Gen',
            'Type your name and get one verse from the Bhagavad Gita to carry into 2027, in plain English, as a card to share.',
            '/2027', 'og-2027.jpg', CSS) + f"""
<header class="hero"><div class="top"><a class="logo" href="/"><b>गी</b>Gita Gen</a></div>
<div class="intro"><h1>Your Gita verse for 2027</h1><p>Type your name. Get one verse from the Bhagavad Gita to carry into the new year, in plain English, as a card for your Story.</p></div></header>
<form class="form" id="go"><label for="name" class="sr" style="position:absolute;left:-9999px">Your first name</label>
<input id="name" maxlength="28" autocomplete="given-name" placeholder="Your first name"><button class="btn gold" type="submit">Get my verse</button></form>
<section class="out" id="out" aria-live="polite"><canvas id="card" width="1080" height="1920" role="img" aria-label="Your verse card"></canvas>
<div class="acts"><button class="btn gold" id="share" type="button">Share to Story</button><button class="btn ghost" id="save" type="button">Save image</button><button class="btn ghost" id="copy" type="button">Copy link</button></div>
<a class="read" id="read" href="/">Read the verse</a>
<p class="small">Your name picks one of {len(card())} verses, so friends get different ones. Your name stays on your phone.</p></section>
<main style="padding:0 22px">{pre('2027')}</main>
<p class="foot">Plain English by Gita Gen. Paintings made with AI image tools.</p>
<script>{JS.replace('__DATA__', json.dumps(card(), ensure_ascii=False)).replace('__BGS__', json.dumps(BGS))}</script>
</body></html>"""
open('/home/claude/gitagen-site/2027.html', 'w').write(html)
print('wrote 2027.html', len(html))
