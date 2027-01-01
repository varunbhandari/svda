# Steve and Varun Do America: Stunt Road

A driving game for kids that runs in a web browser on phones, tablets and computers. It has one level: the real Stunt Road in Calabasas, California, about 4 miles with 1,323 feet of climb.

## Play it

https://varunbhandari.github.io/svda/

## Run it on your computer

There is nothing to install or build. The game has to be served, because browsers block it when `index.html` is opened as a file.

```
python3 -m http.server 8099
```

Then open http://localhost:8099. It needs an internet connection, because three.js comes from a CDN.

## The rules

- Reach each checkpoint before the clock runs out.
- Stay right of the double yellow. Crossing it, or passing the slow minivan, takes time off the clock and adds a handicap at the finish.
- Give cyclists room. Hit one and you go to jail.
- Hold your line when the RT/100 and the Vorteccè come past.
- Smooth driving earns points. Finish with no penalties to win the patch.

Players choose a car, uphill or downhill, and Easy, Medium or Hard.

| Car | Driver |
| --- | --- |
| 199 | Varun |
| Elicé | Steve |

## What is where

| File | What it does |
| --- | --- |
| `game.js` | Driving, traffic, rules, camera, sound and screens |
| `world.js` | Builds the road, hills and plants |
| `art.js` | Cars, cyclists, shadows and lights |
| `rivals.js` | RT/100 engine, Vorteccè driver, tyre smoke |
| `patch.js` | The embroidered patch |
| `cars/` | Car pictures, one per viewing angle |
| `road.json`, `terrain.json`, `backdrop.json` | Survey data for the road and hills |
| `tools/car-models/` | Makes the car pictures: `all.sh` renders them in Blender, `pack.py` puts them in `cars/`, and `wheelmap.py` and `packwheels.py` make the turning wheels |
| `tools/ov.py`, `dem.py`, `proc.py`, `export.py` | Make the road data, run in that order |
| `tools/bot.mjs` | An automatic driver that checks a full run (needs Playwright) |

The tools were written as working scripts and may need small changes to run on another computer.

## Credits

Road © OpenStreetMap contributors via Overture Maps. Elevation: USGS. Keep this credit on the start screen.
