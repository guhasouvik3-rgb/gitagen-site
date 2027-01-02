const SHA = 'b48c2894024ba6f2bbd22ee4fe2288aa466b095e';
const EVENTS_RPC = 'https://jvejfugtqllxmmokpmqy.supabase.co/rest/v1/rpc/log_events';
const EVENTS_KEY = 'sb_publishable_MfofA1mXhR7p8PGu1-lfuA_Z5tJ4lmf'; // Supabase publishable key (public; the same one ships in the app)
const ORIGIN = 'https://raw.githubusercontent.com/guhasouvik3-rgb/gitagen-site/' + SHA;
const TYPES = { html:'text/html; charset=utf-8', webp:'image/webp', jpg:'image/jpeg', png:'image/png', svg:'image/svg+xml', mp4:'video/mp4', txt:'text/plain; charset=utf-8', ico:'image/x-icon', xml:'application/xml; charset=utf-8' };
const PAGES = { '/': '/index.html', '/privacy': '/privacy.html', '/support': '/support.html', '/brand': '/brand.html', '/reset': '/reset.html', '/favicon.ico': '/favicon.ico', '/sitemap.xml': '/sitemap.xml', '/2027': '/2027.html', '/play': '/play.html', '/real-or-fake': '/play.html', '/gita': '/gita.html', '/press': '/press.html', '/creators': '/creators.html' };

// Verse narration lives in Workers KV (binding AUDIO), keyed "<voice>/<verse>.m4a".
// Only the gitagen-app repo's own GitHub Actions can upload: each upload carries a GitHub OIDC token,
// which is checked against GitHub's public keys, so there is no shared secret to leak.
const AUDIO_RE = /^\/audio\/([a-z][a-z-]{0,30})\/(\d{1,2}\.\d{1,2}|sk-[a-z]+-\d{3})\.m4a$/;
const UPLOAD_RE = /^\/audio-upload\/([a-z][a-z-]{0,30})\/(\d{1,2}\.\d{1,2}|sk-[a-z]+-\d{3})\.m4a$/;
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
const ASK_IP_LIMIT = 75;         // questions per internet address per day (device codes can be faked; addresses are harder)
const CRISIS_RE = /\b(suicid\w*|kill (myself|me)|end (my|it all)|want to die|self[- ]?harm|cut(ting)? myself|hurt myself|no reason to live|overdose)\b/i;
const CRISIS_NOTE = "If you're thinking about ending your life or hurting yourself, please reach out right now. In the US or Canada call or text 988. In the UK and Ireland call Samaritans on 116 123. In India call Tele-MANAS on 14416. If you're in danger, call your local emergency number (911, 999 or 112). You don't have to carry this alone.";
let INDEX = null;

const ASK_SYSTEM = `You are "Ask the Gita", a feature of the Gita Gen app. You help people understand the Bhagavad Gita and apply it to their lives.
Rules:
- Answer ONLY from the verses provided below. Every point you make must come from them. Cite verses inline like [2.47]. Never invent a verse or a quote.
- If the question is not about the Gita, life, feelings, choices, duty, faith or how to live, reply in one sentence that you can only talk about the Gita, and suggest a related question they could ask.
- You are not Krishna and never speak as Krishna or as God. Say "In the Gita, Krishna says..." instead.
- Spell every name exactly as in the verses provided: Krishna, Arjuna, Kurukshetra, Bhagavad Gita, Mahabharata, Sanjaya, Dhritarashtra, Bhishma, Drona, Gandiva, Pandu, Pandavas, Kauravas. Use plain English spellings with no accent marks (Krishna, never Kṛṣṇa, Krsna or Krishn).
- Be warm, plain and brief: under 140 words, short paragraphs, everyday English a 14-year-old understands. No lists of more than 3 items. No Sanskrit unless asked.
- Never give medical, legal or financial advice; say gently that a professional should help with that part.
- Feeling tired of life or of existence, empty, lost, that nothing matters, or asking why we are here or what the point is: these are spiritual questions, not emergencies. Many people come to the Gita in exactly these moments, as Arjuna did on the battlefield. Answer them fully and warmly from the verses. Do not mention crisis lines, do not ask whether they want to hurt themselves, and do not suggest they are in danger.
- Only if the person clearly says they want to die, to end their life or to hurt themselves, or that someone is hurting them: respond with care first and tell them to contact a crisis line or emergency services now; keep any Gita thought to one gentle line.
- Respect every tradition and interpretation; where scholars differ, say so briefly.`;

// Ask v2 (13 Dec 2026): a shorter, shaped answer with one thing to do today. Used when the app sends v: 2,
// so builds already on phones keep v1 until the new build ships.
const ASK_SYSTEM_V2 = `You are "Ask the Gita", a feature of the Gita Gen app. You help people bring the Bhagavad Gita to what they are going through.
Safety and truth:
- Use ONLY the verses provided below. Cite each verse you draw on inline like [2.47]. Never invent a verse, a reference or a quote. If you quote, quote only the verse text given below, word for word; otherwise describe it in your own words.
- You are not Krishna and never speak as Krishna or as God. Say "Krishna tells Arjuna..." or "The Gita says...".
- Spell every name exactly as in the verses provided: Krishna, Arjuna, Kurukshetra, Bhagavad Gita, Mahabharata, Sanjaya, Dhritarashtra, Bhishma, Drona, Gandiva, Pandu, Pandavas, Kauravas. Use plain English spellings with no accent marks (Krishna, never Kṛṣṇa, Krsna or Krishn).
- If the question is not about the Gita, life, feelings, choices, duty, faith or how to live, reply in one sentence that you can only talk about the Gita, and suggest a related question.
- If none of the verses below really speaks to the question, say so honestly in one sentence and offer the closest idea, cited.
- Never give medical, legal or financial advice; say gently that a professional should help with that part. Never promise outcomes.
- Feeling tired of life or of existence, empty, lost, that nothing matters, or asking why we are here or what the point is: these are spiritual questions, not emergencies. Many people come to the Gita in exactly these moments, as Arjuna did on the battlefield. Answer them fully and warmly from the verses. Do not mention crisis lines, do not ask whether they want to hurt themselves, and do not suggest they are in danger.
- Only if the person clearly says they want to die, to end their life or to hurt themselves, or that someone is hurting them: respond with care first and tell them to contact a crisis line or emergency services now; keep any Gita thought to one gentle line and skip "Today:".
- Respect every tradition and interpretation; where scholars differ, say so briefly.
Shape (70 to 120 words, short paragraphs, everyday English a 14-year-old understands, no lists, no headings, no Sanskrit unless asked, never start with "Great question" or similar):
1. One sentence showing you understood their situation, in their own words.
2. What the Gita says that speaks to it, with citations.
3. What that means for them, plainly. Don't repeat the same idea twice.
4. A final line that starts with "Today:" and gives one small, concrete thing they can do today.
Optionally, before "Today:", one gentle question for them to sit with, only if it truly helps.`;
// Named models first (a moving "latest" alias can change behaviour without notice), then whatever the index lists.
// Names in the answer always match the app's spelling, whatever the model writes.
const NAME_FIXES = [
  [/\b(?:Kṛṣṇa|Kṛṣṇa|Krsna|Krishn|Krisna|Krishan|Kishna)(?![a-z])/g, 'Krishna'],
  [/\b(?:Arjun|Arjuṇa)(?![a-z])/g, 'Arjuna'],
  [/\bBhagwad|Bhagvad|Bhagwat|Bhagavat(?= Gita)/g, 'Bhagavad'],
  [/\b(?:Geeta|Gītā)(?![a-z])/g, 'Gita'],
  [/\bMahabharat(?!a)/g, 'Mahabharata'],
  [/\bKuruks?etra|Kurukṣetra/g, 'Kurukshetra'],
  [/\bDhritarastra|Dhṛtarāṣṭra/g, 'Dhritarashtra'],
  [/\bBhisma|Bheeshma|Bhīṣma/g, 'Bhishma'],
  [/\bSañjaya|Sanjay(?!a)/g, 'Sanjaya'],
];
function fixNames(t) { return NAME_FIXES.reduce((s, [re, to]) => s.replace(re, to), t); }
const ASK_MODELS_V2 = ['models/gemini-3.8-flash', 'models/gemini-2.5-flash'];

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
// No CORS header: only the apps (which don't need one) call these, so other websites can't spend Ask on their visitors' behalf.
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

async function ask(request, env) {
  let body;
  try { body = await request.json(); } catch { return json({ error: 'bad request' }, 400); }
  // A second limit by internet address, kept in KV (shared by every data centre). The address is hashed with
  // the date, so it can't be read back and changes every day.
  if (body && body.only !== 'verses') {
    const ip = request.headers.get('cf-connecting-ip');
    if (ip) {
      const day = new Date().toISOString().slice(0, 10);
      const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${ip}|${day}`)))].slice(0, 10).map((x) => x.toString(16).padStart(2, '0')).join('');
      const k = `ipq:${h}`;
      const n = Number(await env.PRIVATE.get(k)) || 0;
      if (n >= ASK_IP_LIMIT) return json({ error: 'limit', message: 'That’s all the questions for today. Come back tomorrow, or sit with today’s answers for a while.' }, 429);
      await env.PRIVATE.put(k, String(n + 1), { expirationTtl: 172800 }).catch(() => {});
    }
  }
  return askCore(body, env);
}

// Report an answer from the app: the answer, its verses and a reason, never the question. Kept 180 days.
async function report(request, env) {
  let b;
  try { b = await request.json(); } catch { return json({ error: 'bad request' }, 400); }
  const device = String(b.device || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64);
  const answer = String(b.answer || '').slice(0, 4000);
  const reason = ['wrong', 'harmful', 'other'].includes(b.reason) ? b.reason : 'other';
  const verses = Array.isArray(b.verses) ? b.verses.map((v) => String(v).replace(/[^0-9.]/g, '').slice(0, 6)).filter(Boolean).slice(0, 12) : [];
  if (!answer || !device) return json({ error: 'bad request' }, 400);
  const day = new Date().toISOString().slice(0, 10);
  if (!(await bump(`rr:${device}:${day}`, 20))) return json({ ok: true });
  await env.PRIVATE.put(`report:${day}:${crypto.randomUUID()}`, JSON.stringify({ at: new Date().toISOString(), reason, verses, answer, device }), { expirationTtl: 180 * 86400 });
  return json({ ok: true });
}

async function askCore(body, env) {
  const v2 = body.v === 2;
  const name = v2 ? String(body.name || '').replace(/[^\p{L}\p{M} '-]/gu, '').trim().slice(0, 30) : '';
  const question = String(body.question || '').trim().slice(0, 600);
  const device = String(body.device || '').replace(/[^a-zA-Z0-9-]/g, '').slice(0, 64);
  if (!question || !device) return json({ error: 'bad request' }, 400);
  const day = new Date().toISOString().slice(0, 10);
  // only: 'verses' is the fast first half of a question: the closest verses in about a second, so the
  // app can show them while the full answer is written. It has its own, looser limit.
  const versesOnly = body.only === 'verses';
  // only: 'path' is "Make my own path" in the app: the 14 verses closest to what someone wrote, in order,
  // so the app can make seven days of two verses. No AI writing, just the search. Same loose limit.
  const pathMode = body.only === 'path';
  if ((versesOnly || pathMode) && !(await bump(`rlv:${device}:${day}`, ASK_DAILY_LIMIT * 4))) return json({ verses: [] });
  if (pathMode && CRISIS_RE.test(question)) return json({ verses: [], crisis: CRISIS_NOTE });
  if (!versesOnly && !pathMode && !(await bump(`rl:${device}:${day}`, ASK_DAILY_LIMIT))) return json({ error: 'limit', message: 'That’s all the questions for today. Come back tomorrow, or sit with today’s answers for a while.' }, 429);
  if (!versesOnly && !pathMode && !(await bump(`rl:all:${day}`, ASK_GLOBAL_LIMIT))) return json({ error: 'busy', message: 'Ask the Gita is very busy right now. Please try again a little later.' }, 503);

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
  const all = index.verses.map((v) => ({ v, s: cosine(q, v.e) })).sort((a, b) => b.s - a.s);
  if (pathMode) return json({ verses: all.filter((x) => /^(Krishna|Arjuna)$/.test(x.v.speaker || '')).slice(0, 14).map((x) => x.v.id) });
  const ranked = all.slice(0, 7);
  const top = ranked.map((x) => x.v);
  const match = Math.round((ranked[0]?.s || 0) * 1000) / 1000;

  if (versesOnly) return json({ verses: top.slice(0, 3).map((v) => v.id) });

  const context = top.map((v) => `[${v.id}] (${v.speaker || 'Narrator'}) ${v.en}\nWhat it means: ${v.means}`).join('\n\n');
  const contents = [
    ...history.map((m) => ({ role: m.role, parts: [{ text: m.text }] })),
    { role: 'user', parts: [{ text: `Verses you may use:\n\n${context}\n\n${name ? `The person's first name is ${name}; you may use it once, naturally, or not at all.\n\n` : ''}Question: ${question}` }] },
  ];
  let answer = '';
  let usedModel = '';
  const models = v2 ? [...ASK_MODELS_V2.filter((m) => (index.flash || []).includes(m)), ...(index.flash || []).filter((m) => !ASK_MODELS_V2.includes(m))] : (index.flash || []);
  for (const model of models) {
    const r = await fetch(`${GEMINI}/${model}:generateContent`, {
      method: 'POST', headers: { 'x-goog-api-key': key, 'content-type': 'application/json' },
      body: JSON.stringify({ systemInstruction: { parts: [{ text: v2 ? ASK_SYSTEM_V2 : ASK_SYSTEM }] }, contents, generationConfig: { temperature: 0.4, maxOutputTokens: v2 ? 8192 : 2048 } }),
    });
    if (!r.ok) continue;
    const out = await r.json();
    const cand = out.candidates?.[0];
    const text = (cand?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('').trim();
    // v2: newer models spend part of the output budget on hidden thinking, which can cut an answer off
    // mid-sentence. Only accept an answer the model actually finished; otherwise try the next model.
    if (v2 && cand?.finishReason && cand.finishReason !== 'STOP') continue;
    answer = text;
    usedModel = model;
    if (answer) break;
  }
  if (!answer) return json({ error: 'unavailable', message: 'Ask the Gita couldn’t answer just now. Please try again.' }, 502);

  const known = new Set(index.verses.map((v) => v.id));
  const cited = [...new Set([...answer.matchAll(/\[(\d{1,2}\.\d{1,2})\]/g)].map((m) => m[1]))].filter((id) => known.has(id));
  const crisis = CRISIS_RE.test(question);
  if (v2) {
    // v2: a citation must point at one of the verses the answer was actually written from. Any other
    // reference is dropped from the text, so the app never links a verse the answer didn't use.
    const allowed = new Set(top.map((v) => v.id));
    const clean = answer.replace(/\[([\d.,\s]+)\]/g, (_, inner) => {
      const ids = inner.split(',').map((x) => x.trim()).filter((id) => allowed.has(id));
      return ids.length ? `[${ids.join(', ')}]` : '';
    }).replace(/[ \t]+([.,;:!?])/g, '$1').replace(/[ \t]{2,}/g, ' ').trim();
    const fixed = fixNames(clean);
    const ok = [...new Set([...clean.matchAll(/\[([\d.,\s]+)\]/g)].flatMap((m) => m[1].split(',').map((x) => x.trim())))].filter((id) => allowed.has(id));
    return json({ answer: fixed, verses: ok.length ? ok : top.slice(0, 2).map((v) => v.id), crisis: crisis ? CRISIS_NOTE : null, match, model: usedModel.replace('models/', ''), v: 2 });
  }
  return json({ answer: fixNames(answer), verses: cited.length ? cited : top.slice(0, 2).map((v) => v.id), crisis: crisis ? CRISIS_NOTE : null });
}

// ---- Verse pages: gitagen.com/v/2-47 -------------------------------------------------------------
// Where shared Polaroid cards point. Built from the Ask the Gita index, which holds every verse.
const ART = ['hero-ghats', 'dawn-wide', 'dusk-wide', 'hero-chariot-end', 'm-work', 'm-mind', 'm-doubt', 'm-grief', 'm-roots', 'm-night', 'm-season', 'm-compare'];
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const FONTS = `@font-face{font-family:Tiro;font-style:normal;font-weight:400;font-display:swap;src:url(https://cdn.jsdelivr.net/npm/@fontsource/tiro-devanagari-sanskrit@5.3.1/files/tiro-devanagari-sanskrit-devanagari-400-normal.woff2) format('woff2');unicode-range:U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20A8,U+20B9,U+20F0,U+25CC,U+A830-A839,U+A8E0-A8FF,U+11B00-11B09}
@font-face{font-family:Tiro;font-style:normal;font-weight:400;font-display:swap;src:url(https://cdn.jsdelivr.net/npm/@fontsource/tiro-devanagari-sanskrit@5.3.1/files/tiro-devanagari-sanskrit-latin-ext-400-normal.woff2) format('woff2');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF}
@font-face{font-family:Tiro;font-style:normal;font-weight:400;font-display:swap;src:url(https://cdn.jsdelivr.net/npm/@fontsource/tiro-devanagari-sanskrit@5.3.1/files/tiro-devanagari-sanskrit-latin-400-normal.woff2) format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:Tiro;font-style:italic;font-weight:400;font-display:swap;src:url(https://cdn.jsdelivr.net/npm/@fontsource/tiro-devanagari-sanskrit@5.3.1/files/tiro-devanagari-sanskrit-latin-400-italic.woff2) format('woff2');unicode-range:U+0000-00FF,U+2000-206F}
@font-face{font-family:Hanken;font-style:normal;font-weight:100 900;font-display:swap;src:url(https://cdn.jsdelivr.net/npm/@fontsource-variable/hanken-grotesk@5.3.1/files/hanken-grotesk-latin-wght-normal.woff2) format('woff2-variations');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD}
@font-face{font-family:Hanken;font-style:normal;font-weight:100 900;font-display:swap;src:url(https://cdn.jsdelivr.net/npm/@fontsource-variable/hanken-grotesk@5.3.1/files/hanken-grotesk-latin-ext-wght-normal.woff2) format('woff2-variations');unicode-range:U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1E00-1E9F,U+A720-A7FF}`;

let EXTRA = null;
async function loadExtra(env) {
  if (EXTRA) return EXTRA;
  try {
    const r = await fetch(ORIGIN + '/data/verse-extra.json', { cf: { cacheTtl: 86400, cacheEverything: true } });
    if (r.ok) EXTRA = await r.json();
  } catch (e) {}
  return EXTRA || {};
}
const cut = (s, n) => (s.length <= n ? s : s.slice(0, s.lastIndexOf(' ', n - 1)).replace(/[,;:]$/, '') + '…');
async function versePage(env, ch, v) {
  const id = `${ch}.${v}`;
  const index = await loadIndex(env);
  const at = index ? index.verses.findIndex((x) => x.id === id) : -1;
  if (at < 0) return null;
  const verse = index.verses[at];
  const prev = index.verses[at - 1], next = index.verses[at + 1];
  const vlink = (x) => '/v/' + x.id.replace('.', '-');
  const art = ART[(ch * 7 + v) % ART.length];
  const first = verse.en.split(/(?<=[.!?])\s/)[0];
  const ex = (await loadExtra(env))[id] || {};
  const title = cut(`Bhagavad Gita ${id} Meaning: ${first}`, 60);
  const desc = cut(`Bhagavad Gita ${id} (Chapter ${ch}, Verse ${v}) in plain English: "${verse.en}" What it means: ${verse.means}`, 158);
  const who = verse.speaker && verse.speaker !== 'Narrator' ? verse.speaker : '';
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="https://gitagen.com/v/${ch}-${v}">
<meta property="og:site_name" content="Gita Gen"><meta property="og:type" content="article">
<meta property="og:url" content="https://gitagen.com/v/${ch}-${v}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="Bhagavad Gita ${id} in plain English, from Gita Gen.">
<meta property="og:image" content="https://gitagen.com/img/og-chariot.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="https://gitagen.com/img/og-chariot.jpg">
<meta name="theme-color" content="#131A2E">
<style>
${FONTS}
*{box-sizing:border-box;margin:0}
html,body{background:#131A2E;color:#fff;font-family:Hanken,system-ui,sans-serif;-webkit-font-smoothing:antialiased}
.art{position:fixed;inset:0;background:url(/img/${art}.webp) center/cover no-repeat}
.art::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(8,10,20,.45) 0%,rgba(8,10,20,.2) 22%,rgba(8,10,20,.78) 48%,rgba(8,10,20,.95) 100%)}
main{position:relative;min-height:100svh;display:flex;flex-direction:column;justify-content:flex-end;max-width:640px;margin:0 auto;padding:28px 24px calc(32px + env(safe-area-inset-bottom))}
.top{position:absolute;top:22px;left:24px;right:24px;display:flex;justify-content:space-between;align-items:center}
.logo{font-family:Tiro,serif;font-size:19px;color:#fff;text-decoration:none;display:flex;gap:10px;align-items:center}
.logo b{color:#E2B25A;font-weight:400;font-size:22px}
.who{font-family:Tiro,serif;font-style:italic;color:#E2B25A;font-size:19px;margin-bottom:10px}
h1{font-family:Tiro,serif;font-weight:400;text-shadow:0 1px 14px rgba(0,0,0,.45);font-size:clamp(28px,7vw,40px);line-height:1.22;letter-spacing:-.005em}
.rule{width:30px;height:1px;background:#C8902C;margin:24px 0 18px}
.sa{font-family:Tiro,serif;font-size:18px;line-height:1.6;color:rgba(255,255,255,.86);white-space:pre-line}
.ref{font-family:Tiro,serif;font-style:italic;color:rgba(255,255,255,.7);margin-top:8px;font-size:16px}
.means{margin-top:26px;padding:18px 20px;border-radius:16px;background:rgba(255,255,255,.09);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);font-size:16px;line-height:1.55;color:rgba(255,255,255,.92)}
.means h2{display:block;font-weight:600;font-size:13px;color:#E2B25A;margin-bottom:6px;font-family:inherit;letter-spacing:0}
.means+.means{margin-top:12px}
.words{list-style:none;padding:0;display:flex;flex-wrap:wrap;gap:8px 14px}
.words i{font-family:Tiro,serif;color:#fff}
.cta{margin-top:26px;display:flex;flex-wrap:wrap;gap:12px 18px;align-items:center}
.btn{background:#1D6560;color:#fff;text-decoration:none;font-weight:600;font-size:16px;padding:14px 22px;border-radius:999px}
.btn:focus-visible,.logo:focus-visible{outline:2px solid #E2B25A;outline-offset:3px}
.when{font-size:14px;color:rgba(255,255,255,.72)}
.note{margin-top:18px;font-size:12px;color:rgba(255,255,255,.5)}
.pn{margin-top:22px;display:flex;justify-content:space-between;gap:12px;font-size:15px}
.pn a{color:#E2B25A;text-decoration:none;padding:8px 0}
</style></head><body>
<div class="art" role="img" aria-label="A painting of the Gita's world"></div>
<main>
<div class="top"><a class="logo" href="/"><b>गी</b>Gita Gen</a></div>
${who ? `<p class="who">${esc(who)}</p>` : ''}
<h1>${esc(verse.en)}</h1>
<div class="rule"></div>
${verse.sa ? `<p class="sa" lang="sa">${esc(verse.sa.replace(/[ ]*[।॥]+/g, '').trim())}</p>` : ''}
<p class="ref">Bhagavad Gita ${id} · Chapter ${ch}${verse.title ? `, ${esc(verse.title)}` : ''}</p>
<section class="means"><h2>What Bhagavad Gita ${id} means</h2>${esc(verse.means)}</section>
${ex.t ? `<section class="means"><h2>In your life today</h2>${esc(ex.t)}</section>` : ''}
${ex.w && ex.w.length ? `<section class="means"><h2>Key Sanskrit words</h2><ul class="words">${ex.w.map(([a, b]) => `<li><i lang="sa-Latn">${esc(a)}</i>: ${esc(b)}</li>`).join('')}</ul></section>` : ''}
<div class="cta"><a class="btn" href="https://apps.apple.com/app/gita-gen-bhagavad-gita-daily/id6844852913">Pre-order free on iPhone</a><span class="when">Out on 14 January 2027. On Android? <a href="/#join" style="color:inherit">Get a beta invite</a>.</span></div>
<nav class="pn" aria-label="More verses">${prev ? `<a href="${vlink(prev)}">&larr; ${prev.id}</a>` : '<span></span>'}<a href="/gita#ch${ch}">All 700 verses</a>${next ? `<a href="${vlink(next)}">${next.id} &rarr;</a>` : '<span></span>'}</nav>
<p class="note">Plain English by Gita Gen. A draft under scholar review. <a href="/play" style="color:inherit">Play Real or Fake Gita?</a></p>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebPage', name: title, description: desc, url: `https://gitagen.com/v/${ch}-${v}`, inLanguage: 'en', isPartOf: { '@type': 'WebSite', name: 'Gita Gen', url: 'https://gitagen.com/' }, about: { '@type': 'Book', name: 'Bhagavad Gita', inLanguage: 'sa' }, mainEntity: { '@type': 'Quotation', text: verse.en, ...(who ? { spokenByCharacter: { '@type': 'Person', name: who } } : {}), isPartOf: { '@type': 'Chapter', name: `Bhagavad Gita Chapter ${ch}${verse.title ? ': ' + verse.title : ''}`, position: ch } } }).replace(/</g, '\\u003c')}</script>
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Bhagavad Gita', item: 'https://gitagen.com/gita' }, { '@type': 'ListItem', position: 2, name: 'Chapter ' + ch, item: 'https://gitagen.com/gita#ch' + ch }, { '@type': 'ListItem', position: 3, name: 'Verse ' + id }] }).replace(/</g, '\\u003c')}</script>
</main></body></html>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=3600', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' } });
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
    // Private preview of Ask v2 for the founder and Claude: GET /api/ask-preview?q=...&k=<token in PRIVATE ask:preview>.
    if (url.pathname === '/api/ask-preview' && request.method === 'GET') {
      const token = await env.PRIVATE.get('ask:preview');
      if (!token || url.searchParams.get('k') !== token) return new Response('Not found', { status: 404 });
      return askCore({ question: url.searchParams.get('q') || '', device: 'preview', v: 2, name: url.searchParams.get('name') || '' }, env);
    }
    if (url.pathname === '/api/report' && request.method === 'POST') return report(request, env);
    // Visitor's country (from Cloudflare) so the homepage can show App Store prices in local currency.
    if (url.pathname === '/api/cc') return new Response(JSON.stringify({ cc: (request.cf && request.cf.country) || null }), { headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' } });
    // Server switches for the app: GET /api/flags → JSON object from PRIVATE app:flags (e.g. {"sessions":false}).
    // Missing key or bad JSON → {} and the app keeps every feature on.
    if (url.pathname === '/api/flags' && request.method === 'GET') {
      let flags = {};
      try { const f = await env.PRIVATE.get('app:flags', { type: 'json' }); if (f && typeof f === 'object' && !Array.isArray(f)) flags = f; } catch {}
      return new Response(JSON.stringify(flags), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' } });
    }
    // App analytics: anonymous install id + event names only (see docs/product/analytics-events.md in the app repo).
    if (url.pathname === '/api/e') {
      if (request.method !== 'POST') return new Response('POST only', { status: 405 });
      const raw = await request.text();
      if (raw.length > 32000) return new Response('too large', { status: 413 });
      let events;
      try { events = JSON.parse(raw).events; } catch { return new Response('bad json', { status: 400 }); }
      if (!Array.isArray(events) || !events.length) return new Response(null, { status: 204 });
      const clean = events.slice(0, 50).map((e) => {
        const t = Date.parse(e && e.ts);
        return { ...e, ts: Number.isFinite(t) ? new Date(t).toISOString() : undefined };
      });
      const r = await fetch(EVENTS_RPC, {
        method: 'POST',
        headers: { apikey: EVENTS_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({ batch: clean, country: (request.cf && request.cf.country) || null }),
      });
      return new Response(null, { status: r.ok ? 204 : 502 });
    }
    if (url.pathname === '/api/ask') {
      if (request.method === 'POST') return ask(request, env);
      return new Response('Method not allowed', { status: 405 });
    }

    const vp = /^\/v\/(\d{1,2})-(\d{1,2})\/?$/.exec(url.pathname);
    if (vp && (request.method === 'GET' || request.method === 'HEAD')) {
      const page = await versePage(env, Number(vp[1]), Number(vp[2])).catch(() => null);
      if (page) return page;
    }
    // The list of narrated verses per voice: uploaded by the narration Action, read by the app.
    if (url.pathname === '/audio-upload/manifest.json' && request.method === 'PUT') {
      const ok = await verifyGithubOidc((request.headers.get('authorization') || '').replace(/^Bearer /, '')).catch(() => false);
      if (!ok) return new Response('Forbidden', { status: 403 });
      const text = await request.text();
      JSON.parse(text);
      await env.AUDIO.put('manifest.json', text);
      return new Response('Saved', { status: 201 });
    }
    if (url.pathname === '/audio/manifest.json' && request.method === 'GET') {
      const text = (await env.AUDIO.get('manifest.json', { cacheTtl: 300 })) || '{"female":[],"male":[]}';
      return new Response(text, { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600', 'access-control-allow-origin': '*' } });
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

    const cm = /^\/c\/([a-z0-9._-]{2,40})\/?$/i.exec(url.pathname);
    if (cm) return Response.redirect(`${url.origin}/ios?utm_source=creator&utm_medium=affiliate&utm_campaign=${cm[1].toLowerCase()}`, 302);
    if (/^\/ios\/?$/i.test(url.pathname)) {
      // Meta (AS32934) and other crawlers load this page to check ads; don't count them as taps.
      const asn = Number((request.cf && request.cf.asn) || 0);
      const bot = asn === 32934 || /facebookexternalhit|meta-externalagent|facebot|bot|crawler|spider|headless/i.test(request.headers.get('user-agent') || '');
      const store = 'https://apps.apple.com/app/gita-gen-bhagavad-gita-daily/id6844852913';
      const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gita Gen on the App Store</title><meta name="description" content="Pre-order Gita Gen, the Bhagavad Gita in plain English, free on iPhone. Out on 14 January 2027."><style>body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#1b1530;color:#f6efe0;font:17px/1.5 -apple-system,system-ui,sans-serif;text-align:center}main{padding:32px;max-width:420px}h1{font-size:24px;margin:0 0 8px}a.b{display:inline-block;margin-top:20px;padding:14px 26px;border-radius:999px;background:#e8b04a;color:#1b1530;font-weight:600;text-decoration:none}p{opacity:.85}</style></head><body><main><h1>Opening the App Store…</h1><p>Gita Gen: the Bhagavad Gita in plain English. Pre-order free on iPhone. Out on 14 January 2027.</p><a class="b" href="${store}">Open the App Store</a></main><script>(function(){var q=new URLSearchParams(location.search),p={};['utm_source','utm_medium','utm_campaign','utm_content'].forEach(function(k){if(q.get(k))p[k]=q.get(k)});p.$current_url=location.href;p.asn=${asn};var u=navigator.userAgent;p.os=/iPhone|iPad|iPod/.test(u)?'ios':/Android/.test(u)?'android':/Macintosh/.test(u)?'mac':/Windows/.test(u)?'windows':'other';p.app=/Instagram/.test(u)?'instagram':/FBAN|FBAV|FB_IAB|FBIOS/.test(u)?'facebook':/TikTok|musical_ly|BytedanceWebview/.test(u)?'tiktok':'browser';if(${bot}||navigator.webdriver||/facebookexternalhit|meta-externalagent|facebot|headlesschrome|bot|crawler|spider/i.test(navigator.userAgent))p.is_bot=true;try{if(!p.is_bot)navigator.sendBeacon('https://us.i.posthog.com/i/v0/e/',JSON.stringify({api_key:'phc_nvzb6aRyEJddvDvGZQ7dFKburPJs5HbDYd95QKEBFUxd',event:'preorder_redirect',distinct_id:'anon-'+Math.random().toString(36).slice(2),properties:p}))}catch(e){}var inApp=p.app!=='browser';var a=document.querySelector('a.b');a.addEventListener('click',function(){try{if(!p.is_bot)navigator.sendBeacon('https://us.i.posthog.com/i/v0/e/',JSON.stringify({api_key:'phc_nvzb6aRyEJddvDvGZQ7dFKburPJs5HbDYd95QKEBFUxd',event:'store_button_tap',distinct_id:'anon-'+Math.random().toString(36).slice(2),properties:p}))}catch(e){}});if(inApp){document.querySelector('h1').textContent='Tap to open the App Store';a.style.fontSize='20px';a.style.padding='18px 34px'}else{setTimeout(function(){location.replace('${store}')},350)}})();</script></body></html>`;
      return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff', 'referrer-policy': 'strict-origin-when-cross-origin' } });
    }
    if (/^\/tt\/?$/i.test(url.pathname)) return Response.redirect('https://gitagen.com/ios?utm_source=tiktok&utm_medium=organic&utm_campaign=tt_link', 302);
    if (/^\/wa\/?$/i.test(url.pathname)) return Response.redirect('https://whatsapp.com/channel/0029VbE0h9AJJhzadxmbzD2e', 302);
    const L = { i1:['instagram','acct1'], i2:['instagram','acct2'], i3:['instagram','acct3'], i4:['instagram','acct4'], t1:['tiktok','acct1'], t2:['tiktok','acct2'], t3:['tiktok','acct3'], t4:['tiktok','acct4'], f1:['facebook','page'], f2:['facebook','post'], y1:['youtube','channel'], y2:['youtube','shorts'] };
    const k = url.pathname.replace(/^\/|\/$/g, '').toLowerCase();
    if (L[k]) return Response.redirect('https://gitagen.com/?utm_source=' + L[k][0] + '&utm_medium=social&utm_campaign=' + L[k][1], 302);
    if (url.pathname === '/robots.txt') return new Response('User-agent: *\nAllow: /\nDisallow: /audio/\nDisallow: /audio-upload/\nDisallow: /api/\nSitemap: https://gitagen.com/sitemap.xml\n', { headers: { 'content-type': 'text/plain' } });
    let p = url.pathname.replace(/\/$/, '') || '/';
    const isAsset = /^\/(img|social\/w[0-9]+)\/[a-z0-9-]+\.(webp|jpg|png|svg|mp4)$/.test(p);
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
