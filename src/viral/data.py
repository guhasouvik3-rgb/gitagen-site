import json, glob
V = {}
for f in sorted(glob.glob('/home/claude/gitagen-app/content/en/ch*.json')):
    for k, v in json.load(open(f))['verses'].items(): V[k] = v['en']

GAME_REAL = ['2.3','2.15','2.22','2.23','2.27','2.38','2.40','2.47','2.50','2.62','3.8','3.21','3.27','3.37',
             '4.7','5.18','6.5','6.6','6.16','6.17','6.19','6.26','6.32','6.35','6.40','7.7','9.26','10.20',
             '10.41','11.32','12.13','16.21','3.35','2.14','18.66','4.36']
CARD = ['2.40','2.47','2.50','2.14','2.38','3.8','3.21','3.35','4.36','5.18','6.5','6.6','6.17','6.19','6.26',
        '6.32','6.35','6.40','7.7','9.22','9.26','9.31','10.11','10.20','10.41','12.13','12.8','18.66',
        '2.15','2.23','2.65','3.19','4.38','6.30','11.49','18.78']
# Circulating lines wrongly credited to the Gita (popular "Gita Saar" poster); none appear in our 700 verses.
FAKE_POP = [
 ("Whatever happened, happened for the good. Whatever is happening is happening for the good. Whatever will happen will also be for the good.", '6.40'),
 ("Change is the law of the universe. You can be a millionaire or a pauper in an instant.", '2.14'),
 ("You came empty-handed, and you will leave empty-handed.", '2.28'),
 ("What did you bring with you that you have lost? What did you create that has been destroyed?", '2.28'),
 ("Why do you worry without cause? Whom do you fear without reason? Who can kill you?", '2.19'),
 ("What is yours today was someone else's yesterday, and will be someone else's tomorrow.", '2.28'),
]
# Lines we wrote to test players. Clearly revealed as ours.
FAKE_OURS = [
 ("Fear is a guest. Don't give it a room, Arjuna.", '2.3'),
 ("Karma remembers what the mind forgets.", '3.27'),
 ("The universe gives back the energy you put out.", '3.27'),
 ("Don't wait for the perfect moment, Arjuna. Make this moment perfect.", '3.8'),
 ("Silence is the language of the soul.", '6.19'),
 ("A calm mind wins battles that an army cannot.", '2.65'),
 ("Pain is temporary. Your story is eternal.", '2.14'),
 ("Whoever masters their breath masters their destiny.", '6.26'),
 ("Let go of the rope, Arjuna, and the river will carry you.", '2.47'),
 ("Your phone can wait. Your soul cannot.", '6.17'),
]
for k in GAME_REAL + CARD + [n for _, n in FAKE_POP + FAKE_OURS]: assert k in V, k
low = ' '.join(V.values()).lower()
for t, _ in FAKE_POP + FAKE_OURS:
    assert t.lower()[:30] not in low, t
def game():
    return {'real': [[k, V[k]] for k in GAME_REAL],
            'pop': [[t, n, V[n]] for t, n in FAKE_POP],
            'ours': [[t, n, V[n]] for t, n in FAKE_OURS]}
def card(): return [[k, V[k]] for k in CARD]
if __name__ == '__main__':
    for k in GAME_REAL+CARD: print(k, len(V[k]), V[k][:70])
