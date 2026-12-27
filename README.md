# j-levy.com

Jeremy Levy's personal site: drive a black GTI through a tunnel of light, stopping at each job, or read it all as a list.

```
npm install
npm start        # work on it locally
npm test         # checks how the car drives and stops
npm run build    # writes ./build, which Firebase Hosting serves
```

- **Words** live in `index.html`, once. The drive reads its stops from there (`data-stop` is the order on the track).
- `src/drive.js` moves the car, `src/scene.js` draws it, `src/tunnel.js` is the surroundings, `src/car.js` is the car.
- Without WebGL 2, or if the drive fails to start, visitors get the readable page.
- The car (`public/car.bin`) was measured from photographs of the same generation of GTI and scaled to VW's published size. `tools/car` builds it and `tools/pack_car.mjs` packs it; the commands are at the top of that file. Wheels, trim, badges and proportions were then checked against Jeremy's own car. The number plate is made up, and no photos are stored here.
- `src/sound.js` makes the horn and the optional engine sound. Nothing plays until a visitor asks.
- Keys: arrows or WASD drive, Shift boosts, H horn, F flashes the lights, C changes camera, L changes the light color, M turns engine sound on.
- `public/share.jpg` is the link preview image.
