# 🍜 Sawadee Baht — Thai Restaurant Idle Simulator

A complete, self-contained **3D idle/clicker game** built with [Three.js](https://threejs.org/). Build your Thai restaurant empire from a single wok up to a full five-station kitchen, hire chefs to cook automatically, upgrade your recipes, and expand your franchise for permanent bonuses — all rendered in a real-time 3D dining room you can rotate and tap on.

Play it live once GitHub Pages is enabled for this repo (Settings → Pages → Deploy from branch → `main` / root), or run it locally — see below.

## Gameplay

- **Tap a cooking station** to cook a dish by hand and earn Baht (฿).
- **Upgrade Value** — makes every dish from that station worth more.
- **Upgrade Speed** — cooks faster, so both manual and automatic income go up.
- **Hire a Chef** (up to 8 per station) — chefs cook automatically forever, even while you're looking elsewhere, and keep earning while you're away (capped at 4 hours of offline progress).
- **Unlock new stations** as you earn more: Pad Thai → Tom Yum Soup → Green Curry → Mango Sticky Rice → Thai Iced Tea. Each is pricier, slower, but far more valuable.
- **Expand Franchise (prestige)** — once you've earned enough lifetime Baht, reset your kitchen for permanent Franchise Points that boost *all* future income by +12% each, forever.
- The restaurant is alive: lanterns sway, chefs bob at their stations, and customers wander in and out.
- Progress **autosaves** to your browser's local storage every few seconds, plus on tab close/hide.

## Tech

- Plain HTML/CSS/JS, no build step, no server required (just static files).
- [Three.js](https://threejs.org/) r160, loaded via CDN `importmap` — no bundler needed.
- `OrbitControls` for drag-to-look-around camera control.
- All art is procedural (primitive geometry + canvas textures) — zero external image/audio assets, so the whole game is just a handful of text files.
- Tiny WebAudio-based sound effects (cook blip, cash-register ding, unlock chime, prestige fanfare) — mutable with the 🔊 button.

## Files

| File | Purpose |
|---|---|
| `index.html` | Page shell, UI markup, importmap for Three.js |
| `style.css` | All styling (mobile-first idle-game UI) |
| `render.js` | The 3D scene: restaurant, stations, chefs, lanterns, customers, raycasting |
| `main.js` | Game state, economy/balancing formulas, save/load, offline earnings, UI rendering |

## Running locally

Because the game uses ES module `import`s, most browsers require it to be served over `http://` rather than opened directly as a `file://` URL. Any static file server works:

```bash
# Python 3
python -m http.server 8080

# or Node
npx serve .
```

Then open `http://localhost:8080` (or whatever port it prints).

## Deploying to GitHub Pages

1. Push this repo to GitHub (already done if you're reading this on GitHub!).
2. Go to **Settings → Pages**.
3. Under "Build and deployment", choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
4. Save — your game will be live at `https://<your-username>.github.io/<repo-name>/` within a minute or two.

## Ideas for future expansion

- More dish tiers / a second prestige layer ("Open a second location")
- Daily login bonuses or achievements
- Seated customers who visibly eat and tip
- Cloud save via a backend or GitHub Gist sync
- Music track and more elaborate SFX

Enjoy, and sawadee ka! 🙏
