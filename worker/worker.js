const SHA = '2679847b280b97088119037e7995c178692d0608';
const ORIGIN = 'https://raw.githubusercontent.com/guhasouvik3-rgb/gitagen-site/' + SHA;
const TYPES = { html:'text/html; charset=utf-8', webp:'image/webp', jpg:'image/jpeg', png:'image/png', svg:'image/svg+xml', mp4:'video/mp4', txt:'text/plain; charset=utf-8' };
const PAGES = { '/': '/index.html', '/privacy': '/privacy.html' };

// Verse narration lives in Workers KV (binding AUDIO), keyed "<voice>/<verse>.m4a".
// Only the gitagen-app repo's own GitHub Actions can upload: each upload carries a GitHub OIDC token,
// which is checked against GitHub's public keys, so there is no shared secret to leak.
const AUDIO_RE = /^\/audio\/([a-z]+)\/(\d{1,2}\.\d{1,2})\.m4a$/;
const UPLOAD_RE = /^\/audio-upload\/([a-z]+)\/(\d{1,2}\.\d{1,2})\.m4a$/;
const OIDC_ISSUER = 'https://token.actions.githubusercontent.com';
const OIDC_AUDIENCE = 'gitagen-audio';
const OIDC_REPO = 'guhasouvik3-rgb/gitagen-app';

function b64urlToBytes(s) {
  s = s.replace(/-/g, '+').replace(/_/g, '/');
  while (s.length % 4) s += '=';
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function verifyGithubOidc(token) {
  const parts = (token || '').split('.');
  if (parts.length !== 3) return false;
  const header = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(b64urlToBytes(parts[1])));
  if (header.alg !== 'RS256') return false;
  if (claims.iss !== OIDC_ISSUER || claims.aud !== OIDC_AUDIENCE || claims.repository !== OIDC_REPO) return false;
  const now = Math.floor(Date.now() / 1000);
  if (!(claims.exp > now && claims.nbf <= now + 60)) return false;
  const jwks = await (await fetch(OIDC_ISSUER + '/.well-known/jwks', { cf: { cacheTtl: 3600, cacheEverything: true } })).json();
  const jwk = (jwks.keys || []).find((k) => k.kid === header.kid);
  if (!jwk) return false;
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64urlToBytes(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
}

async function serveAudio(request, env, key) {
  const buf = await env.AUDIO.get(key, { type: 'arrayBuffer', cacheTtl: 86400 });
  if (!buf) return new Response('Not found', { status: 404 });
  const size = buf.byteLength;
  const base = {
    'content-type': 'audio/mp4',
    'accept-ranges': 'bytes',
    'cache-control': 'public, max-age=2592000',
    'access-control-allow-origin': '*',
  };
  // iPhone audio players ask for byte ranges; answer them properly.
  const m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get('range') || '');
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : size - Number(m[2]);
    let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start < 0) start = 0;
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${size}` } });
    return new Response(buf.slice(start, end + 1), { status: 206, headers: { ...base, 'content-range': `bytes ${start}-${end}/${size}`, 'content-length': String(end - start + 1) } });
  }
  return new Response(request.method === 'HEAD' ? null : buf, { headers: { ...base, 'content-length': String(size) } });
}


// ---- Ask the Gita ------------------------------------------------------------------------------
// The index (verses + embeddings) and the Gemini key arrive from the gitagen-app repo's GitHub Action,
// authenticated with its OIDC token, and live in the PRIVATE KV namespace (binding PRIVATE).
const GEMINI = 'https://generativelanguage.googleapis.com/v1beta';
const ASK_DAILY_LIMIT = 25;      // questions per device per day
const ASK_GLOBAL_LIMIT = 4000;   // questions per day across everyone, a cost ceiling
const CRISIS_RE = /\b(suicid\w*|kill (myself|me)|end (my|it all)|want to die|self[- ]?harm|cut(ting)? myself|hurt myself|no reason to live|overdose)\b/i;
const CRISIS_NOTE = "If you're thinking about ending your life or hurting yourself, please reach out right now. In the US or Canada call or text 988. In the UK and Ireland call Samaritans on 116 123. In India call Tele-MANAS on 14416. If you're in danger, call your local emergency number (911, 999 or 112). You don't have to carry this alone.";
let INDEX = null;

const ASK_SYSTEM = `You are "Ask the Gita", a feature of the Gita Gen app. You help people understand the Bhagavad Gita and apply it to their lives.
Rules:
- Answer ONLY from the verses provided below. Every point you make must come from them. Cite verses inline like [2.47]. Never invent a verse or a quote.
- If the question is not about the Gita, life, feelings, choices, duty, faith or how to live, reply in one sentence that you can only talk about the Gita, and suggest a related question they could ask.
- You are not Krishna and never speak as Krishna or as God. Say "In the Gita, Krishna says..." instead.
- Be warm, plain and brief: under 140 words, short paragraphs, everyday English a 14-year-old understands. No lists of more than 3 items. No Sanskrit unless asked.
- Never give medical, legal or financial advice; say gently that a professional should help with that part.
- If the person mentions wanting to die, self-harm or abuse, respond with care first and tell them to contact a crisis line or emergency services now; keep any Gita thought to one gentle line.
- Respect every tradition and interpretation; where scholars differ, say so briefly.`;

async function geminiKey(env) { return env.PRIVATE.get('ask:key'); }
async function loadIndex(env) {
  if (!INDEX) INDEX = await env.PRIVATE.get('ask:index', { type: 'json' });
  return INDEX;
}
function cosine(a, b) {
  let d = 0, na = 0, nb = 0;
  for (let i = 0; i < a.length; i++) { d += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
  return d / (Math.sqrt(na * nb) || 1);
}
// Question limits are counted in the edge cache, not KV: free KV allows only 1,000 writes a day.
// They are soft limits (counted per Cloudflare location, and the cache can forget), which is enough to stop abuse.
async function bump(key, limit) {
  const req = new Request(`https://gitagen.com/__rl/${encodeURIComponent(key)}`);
  const hit = await caches.default.match(req);
  const n = hit ? Number(await hit.text()) || 0 : 0;
  if (n >= limit) return false;
  await caches.default.put(req, new Response(String(n + 1), { headers: { 'cache-control': 'max-age=172800' } }));
  return true;
}
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });

async function ask(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad request' }, 400); }
  const question = String(body.question || '').trim().slice(0, 600);
  const device = String(body.device || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64);
  if (!question || !device) return json({ error: 'bad request' }, 400);
  const day = new Date().toISOString().slice(0, 10);
  if (!(await bump(`rl:${device}:${day}`, ASK_DAILY_LIMIT))) return json({ error: 'limit', message: 'That’s all the questions for today. Come back tomorrow, or sit with today’s answers for a while.' }, 429);
  if (!(await bump(`rl:all:${day}`, ASK_GLOBAL_LIMIT))) return json({ error: 'busy', message: 'Ask the Gita is very busy right now. Please try again a little later.' }, 503);

  const [index, key] = await Promise.all([loadIndex(env), geminiKey(env)]);
  if (!index || !key) return json({ error: 'unavailable', message: 'Ask the Gita is being set up. Please try again soon.' }, 503);

  // Find the verses closest in meaning to the question (and to the recent conversation).
  const history = Array.isArray(body.history) ? body.history.slice(-6).map((m) => ({ role: m.role === 'user' ? 'user' : 'model', text: String(m.text || '').slice(0, 800) })) : [];
  const recent = history.filter((m) => m.role === 'user').map((m) => m.text).slice(-2).join('\n');
  const er = await fetch(`${GEMINI}/${index.model}:embedContent`, {
    method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
    body: JSON.stringify({ model: index.model, content: { parts: [{ text: `${recent}\n${question}`.trim() }] }, taskType: 'RETRIEVAL_QUERY', outputDimensionality: 256 }),
  });
  if (!er.ok) return json({ error: 'unavailable', message: 'Ask the Gita couldn’t answer just now. Please try again.' }, 502);
  const q = (await er.json()).embedding.values;
  const top = index.verses.map((v) => ({ v, s: cosine(q, v.e) })).sort((a, b) => b.s - a.s).slice(0, 7).map((x) => x.v);

  const context = top.map((v) => `[${v.id}] (${v.speaker || 'Narrator'}) ${v.en}\nWhat it means: ${v.means}`).join('\n\n');
  const contents = [
    ...history.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
    { role: 'user', parts: [{ text: `Verses you may use:\n\n${context}\n\nQuestion: ${question}` }] },
  ];
  let answer = '';
  for (const model of index.flash || []) {
    const r = await fetch(`${GEMINI}/${model}:generateContent`, {
      method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: ASK_SYSTEM }] }, contents, generationConfig: { temperature: 0.4, maxOutputTokens: 2048 } }),
    });
    if (!r.ok) continue;
    const out = await r.json();
    answer = (out.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('').trim();
    if (answer) break;
  }
  if (!answer) return json({ error: 'unavailable', message: 'Ask the Gita couldn’t answer just now. Please try again.' }, 502);

  const known = new Set(index.verses.map((v) => v.id));
  const cited = [...new Set([...answer.matchAll(/\[(\d{1,2}\.\d{1,2})\]/g)].map((m) => m[1]))].filter((id) => known.has(id));
  const crisis = CRISIS_RE.test(question);
  return json({ answer, verses: cited.length ? cited : top.slice(0, 2).map((v) => v.id), crisis: crisis ? CRISIS_NOTE : null });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if ((url.hostname !== 'gitagen.com' && url.hostname.endsWith('gitagen.com')) || url.hostname.endsWith('gitagen.app')) {
      url.hostname = 'gitagen.com'; url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }


    const adm = /^\/ask-admin\/(index|key)$/.exec(url.pathname);
    if (adm && request.method === 'PUT') {
      const ok = await verifyGithubOidc((request.headers.get('authorization') || '').replace(/^Bearer /, '')).catch(() => false);
      if (!ok) return new Response('Forbidden', { status: 403 });
      const text = await request.text();
      if (adm[1] === 'index') { JSON.parse(text); INDEX = null; }
      await env.PRIVATE.put(`ask:${adm[1]}`, text);
      return new Response('Saved', { status: 201 });
    }
    if (url.pathname === '/api/ask') {
      if (request.method === 'OPTIONS') return new Response(null, { headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'content-type' } });
      if (request.method === 'POST') return ask(request, env);
      return new Response('Method not allowed', { status: 405 });
    }

    const up = UPLOAD_RE.exec(url.pathname);
    if (up) {
      if (request.method !== 'PUT' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
      const ok = await verifyGithubOidc((request.headers.get('authorization') || '').replace(/^Bearer /, '')).catch(() => false);
      if (!ok) return new Response('Forbidden', { status: 403 });
      const key = `${up[1]}/${up[2]}.m4a`;
      if (request.method === 'HEAD') return new Response(null, { status: (await env.AUDIO.get(key, { type: 'stream' })) ? 200 : 404 });
      const body = await request.arrayBuffer();
      if (body.byteLength < 1000 || body.byteLength > 3_000_000) return new Response('Bad size', { status: 400 });
      await env.AUDIO.put(key, body);
      return new Response('Saved', { status: 201 });
    }
    const au = AUDIO_RE.exec(url.pathname);
    if (au && (request.method === 'GET' || request.method === 'HEAD')) return serveAudio(request, env, `${au[1]}/${au[2]}.m4a`);

    const L = { i1:['instagram','acct1'], i2:['instagram','acct2'], i3:['instagram','acct3'], i4:['instagram','acct4'], t1:['tiktok','acct1'], t2:['tiktok','acct2'], t3:['tiktok','acct3'], t4:['tiktok','acct4'] };
    const k = url.pathname.replace(/^\/|\/$/g, '').toLowerCase();
    if (L[k]) return Response.redirect('https://gitagen.com/?utm_source=' + L[k][0] + '&utm_medium=social&utm_campaign=' + L[k][1], 302);
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\nDisallow: /audio/\nDisallow: /audio-upload/\nDisallow: /api/\n', { headers: { 'content-type': 'text/plain' } });
    let p = url.pathname.replace(/\/$/, '') || '/';
    const isAsset = /^\/img\/[a-z0-9-]+\.(webp|jpg|png|svg|mp4)$/.test(p);
    if (!isAsset) p = PAGES[p] || '/index.html';
    const ext = p.split('.').pop();
    // Video needs byte ranges (Safari on iPhone will not play it otherwise).
    const range = ext === 'mp4' ? request.headers.get('range') : null;
    const res = await fetch(ORIGIN + p, { headers: range ? { range } : {}, cf: { cacheTtl: 31536000, cacheEverything: true } });
    if (!res.ok) return new Response('Not found', { status: 404 });
    const h = new Headers({
      'content-type': TYPES[ext] || 'application/octet-stream',
      'cache-control': isAsset ? 'public, max-age=31536000, immutable' : 'public, max-age=300',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'strict-origin-when-cross-origin'
    });
    if (ext === 'mp4') {
      h.set('accept-ranges', 'bytes');
      for (const n of ['content-range', 'content-length']) { const v = res.headers.get(n); if (v) h.set(n, v); }
    }
    return new Response(res.body, { status: res.status, headers: h });
  }
};
