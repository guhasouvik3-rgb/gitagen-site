"""Builds index.html for production (repo root) or a local preview in /tmp/sitedev."""
import sys, os, shutil
mode = sys.argv[1] if len(sys.argv) > 1 else 'prod'
s = open('src/index.html').read()
if mode == 'dev':
    rep = {'{{FONTHOST}}': 'http://localhost:8766', '{{TIRO}}': '/fonts/tiro/', '{{HANKEN}}': '/fonts/hanken/', '{{SUPABASE_URL}}': '', '{{SUPABASE_ANON_KEY}}': ''}
else:
    rep = {'{{FONTHOST}}': 'https://cdn.jsdelivr.net',
           '{{TIRO}}': 'https://cdn.jsdelivr.net/npm/@fontsource/tiro-devanagari-sanskrit@5.3.1/files/',
           '{{HANKEN}}': 'https://cdn.jsdelivr.net/npm/@fontsource-variable/hanken-grotesk@5.3.1/files/',
           '{{SUPABASE_URL}}': 'https://jvejfugtqllxmmokpmqy.supabase.co',
           '{{SUPABASE_ANON_KEY}}': 'sb_publishable_MfofA1mXhR7p8PGu1-lfuA_Z5tJ4lmf'}
for a, b in rep.items():
    s = s.replace(a, b)
assert '{{' not in s, 'unreplaced placeholder'
if mode == 'dev':
    d = '/tmp/sitedev'
    os.makedirs(d, exist_ok=True)
    open(f'{d}/index.html', 'w').write(s)
    for n in ['img', 'privacy.html']:
        p = f'{d}/{n}'
        if not os.path.lexists(p): os.symlink(os.path.abspath(n), p)
else:
    open('index.html', 'w').write(s)
print(mode, len(s))
