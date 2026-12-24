FONTS = open('/home/claude/w1fix/fonts.css').read()
PH = """<script>
!function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once unregister identify reset get_distinct_id set_config opt_in_capturing opt_out_capturing".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
posthog.init('phc_nvzb6aRyEJddvDvGZQ7dFKburPJs5HbDYd95QKEBFUxd',{api_host:'https://us.i.posthog.com',persistence:'memory',person_profiles:'identified_only',disable_session_recording:true,capture_pageleave:true});
function ph(n,p){try{posthog.capture(n,p||{})}catch(e){}}
</script>"""
APP = 'https://apps.apple.com/app/gita-gen-bhagavad-gita-daily/id6844852913'
def head(title, desc, url, og, extra=''):
    return f"""<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{title}</title><meta name="description" content="{desc}">
<link rel="canonical" href="https://gitagen.com{url}">
<meta property="og:site_name" content="Gita Gen"><meta property="og:type" content="website"><meta property="og:url" content="https://gitagen.com{url}">
<meta property="og:title" content="{title}"><meta property="og:description" content="{desc}">
<meta property="og:image" content="https://gitagen.com/img/{og}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="https://gitagen.com/img/{og}">
<meta name="theme-color" content="#131A2E"><link rel="icon" href="/favicon.ico" sizes="48x48"><link rel="apple-touch-icon" href="/img/apple-touch-icon.png">
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<style>{FONTS}
*{{box-sizing:border-box;margin:0;padding:0}}
html,body{{background:#131A2E;color:#fff;font-family:Hanken,system-ui,sans-serif;-webkit-font-smoothing:antialiased}}
a{{color:inherit}}
.top{{display:flex;justify-content:space-between;align-items:center;padding:20px 22px}}
.logo{{font-family:Tiro,serif;font-size:19px;text-decoration:none;display:flex;gap:10px;align-items:center}}
.logo b{{color:#E2B25A;font-weight:400;font-size:22px}}
.btn{{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:#1D6560;color:#fff;text-decoration:none;font:600 16px Hanken,system-ui,sans-serif;padding:15px 24px;border-radius:999px;border:0;cursor:pointer}}
.btn.gold{{background:#E2B25A;color:#131A2E}}
.btn.ghost{{background:rgba(255,255,255,.1);color:#fff}}
.btn:focus-visible,input:focus-visible,.logo:focus-visible{{outline:2px solid #E2B25A;outline-offset:3px}}
.pre{{margin:40px auto 0;max-width:520px;padding:22px;border-radius:18px;background:rgba(255,255,255,.06);text-align:center}}
.pre p{{font-size:15px;line-height:1.5;color:rgba(255,255,255,.8);margin-bottom:14px}}
.foot{{text-align:center;font-size:12px;color:rgba(255,255,255,.45);padding:28px 20px calc(28px + env(safe-area-inset-bottom))}}
@media (prefers-reduced-motion:reduce){{*{{transition:none!important;animation:none!important}}}}
{extra}
</style>{PH}</head><body>"""
def pre(place):
    return f"""<div class="pre"><p>All 700 verses in plain English, with the Sanskrit, stories and comics. Out on iPhone 14 January.</p>
<a class="btn" href="{APP}" onclick="ph('preorder_click',{{place:'{place}'}})">Pre-order Gita Gen free</a></div>"""
