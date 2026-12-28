# 3D Career Journey Portfolio

A 3D career-journey portfolio built with three.js. Press **Start** and the character walks
down the street at a normal pace and into each company building. A card shows the roles
there, and a year counter runs through the years. Conference trips play as flights on a
3D globe, in the year they happened.

**Controls:** ▶/❚❚ play/pause (Space) · 1×/1.5×/2× speed · 🔊 sound on/off · ⏮ ⏭ previous/next stop (← →, mouse wheel, or swipe) ·
click any entry on the right-hand timeline to jump there.

## Files
| File        | What it is                                                  |
|-------------|-------------------------------------------------------------|
| `config.js` | **Edit this.** Name, links, companies, roles, conferences, CVEs, tools, car colours. |
| `assets/`   | 3D models, textures, sky and Earth maps. **Must be uploaded too.** |
| `main.js`   | The journey: timeline, cards, globe, home interior, camera.  |
| `world.js`  | The street: road, offices, house, trees, people, vehicles.   |
| `office.js` | The office interiors. Set `office: 'meeting'` on a company to show him leading a team. |
| `engine.js` | Lighting, post-processing, loading, quality levels.          |
| `audio.js`  | Music and sound effects. To use your own track, replace `assets/music.mp3` and set `LOOP` to its length. |
| `style.css`, `index.html` | Interface and page shell. three.js loads from jsDelivr. |

Quality adjusts itself if a device is slow. To force a level, add `?quality=2` (best), `1` or `0` to the address.

## Run locally
ES modules need a web server (opening the file directly won't work):
```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Deploy to GitHub Pages
1. Create a repo named `<your-username>.github.io` (or any repo name).
2. Put these files in the repo root and push.
3. In the repo, go to **Settings → Pages**, set **Source: Deploy from a branch**, branch `main`, folder `/ (root)`.
4. The site goes live at `https://<your-username>.github.io/` (or `/<repo-name>/`).

## Adding a company
Add an entry to `companies` in `config.js`. A building, a timeline dot and a card are created for it automatically.

## Home (last stop)
After the last company he walks home. Inside the house are three views: the **Hall of CVEs**
(`cves` — real `CVE-YYYY-NNNNN` IDs link to NVD automatically), the **certificate wall**
(`certifications`) and the **desk**, with one monitor per tool (`tools`, each with
`description`, `tags` and `links`) plus a blog screen (`blogs`, `blogLinks`).

## Adding a conference
Add an entry to `conferences` with `year`, `city`, `lat`/`lon`, and `during` (the company
`name` or `short` you were at). Set `talk` for the talk title and `links` for slides / video /
event-page buttons on the card. Hovering the card pauses the journey so people can click.

## Credits (keep these when you publish)
- People and motion capture: [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), MIT licence
- Trees: generated with [EZ-Tree](https://github.com/dgreenheck/ez-tree) by Daniel Greenheck, MIT licence
- Skies: [Poly Haven](https://polyhaven.com), CC0
- Earth maps: [Solar System Scope](https://www.solarsystemscope.com/textures/), CC BY 4.0
- Grass: [OpenGameArt](http://opengameart.org/content/dark-grass), CC BY 3.0
- Brick and wood textures, and the three.js library: [three.js](https://github.com/mrdoob/three.js), MIT licence
- Sign lettering: Droid Sans, Apache 2.0
- The auto, SUV, jet, bag, laptop, buildings and furniture were modelled, and the music composed, for this site.
