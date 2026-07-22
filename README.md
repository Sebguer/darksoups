# DARK SOUPS

*an overcooked soulslike*

The patrons hunger. The kitchen is cursed. The soup must flow. Serve five feasts and
the Glutton himself — Keeper of the Golden Ladle — will come to dine. Feed him what he
demands, and strike while he is gorged.

## Run it

Open `index.html` in any browser, or serve the folder:

```sh
python3 -m http.server 8000
# then visit http://localhost:8000
```

No dependencies, no build step — vanilla JS + canvas.

## Controls

| Key | Action |
|---|---|
| WASD / arrows | move |
| E | interact — tap to grab/place/serve, **hold** to chop or rest at the bonfire |
| Space / K | dodge roll (i-frames, costs stamina) |
| J / F | pan swing (costs stamina) |
| Q | drink broth flask (heals, but slows you mid-gulp) |
| 1 / 2 / 3 | spend souls at the bonfire (vigor / endurance / extra flask) |
| Esc / P | pause |

## How it plays

**The Overcooked half** — grab raw ingredients from crates, chop them on boards, drop
three chopped ingredients into a pot, and serve the finished soup at the glowing hatch
before the order expires. Wrong combination cooks into worthless sludge; leave a done
soup on the heat too long and it burns. Expired orders scald *you* — the patrons' wrath
does real damage.

- **Abyssal Broth** — onion, onion, tomato
- **Stew of Mercy** — mushroom, mushroom, onion
- **Crimson Pottage** — tomato, tomato, mushroom

**The soulslike half** — hollow rats and cursed onions crawl from the floor grates while
you cook. Stamina gates your rolls and pan swings. Dying drops every soul you carry as a
bloodstain at the spot you fell; die again before reclaiming it and they're gone forever.
Rest at the bonfire to heal and refill your flask — but resting stirs the kitchen's foes
anew. Souls buy permanent upgrades at the bonfire.

**The boss** — after five feasts the doors slam shut. The Glutton stomps the kitchen,
charging, sweeping his golden ladle, and slamming shockwaves — while demanding a specific
dish. Cook it under fire and bring it to him: he devours it, takes heavy damage, and
staggers, gorged and helpless. Pan swings chip him; feeding fells him.

## Development

`game.js` exposes a `window.DS` debug handle used by the headless smoke test in
`test/smoke.js`, which loads the real game in a Node `vm` with a stubbed DOM and drives
a full session: cook-and-serve loop, death/bloodstain/reclaim, boss feed-and-kill,
victory, restart, plus a 3600-frame random-input soak.

```sh
node test/smoke.js
```
