# j-levy.com

Jeremy Levy's personal site: drive a black GTI round a track, stopping at each job, or read it all as a list.

```
npm install
npm start        # work on it locally
npm test         # checks how the car drives and stops
npm run build    # writes ./build, which Vercel serves
```

- **Hosting:** Vercel builds every push. Merging to `master` updates the live site; other branches get their own preview link.
- **Words** live in `index.html`, once. The drive reads its stops from there (`data-stop` is the order on the track).
- `src/drive.js` moves the car, `src/scene.js` points the camera and draws each frame, `src/scenes.js` is what stands around the track, `src/car.js` is the car.
- `src/race.js` is the timed lap: its own driving (grip limits, walls, a racing line that pays off), the clock, and the visitor's best five laps, kept in their browser. The numbers to tune are at the top. The tour doesn't use any of it.
- On-screen controls follow the last thing used: key caps for a keyboard, or a round steering pad and pedals for touch. The pad steers by how far it is pushed.
- `src/light.js` works out the light and every reflection in the shader, so there are no reflection textures to redraw each frame. `src/post.js` adds the glare and the final colour.
- Three scenes share the track: light tunnel, night circuit and sunset coast. If frames run late, `scene.js` lowers the resolution, but only while that really helps.
- Without WebGL 2, or if the drive fails to start, visitors get the readable page.
- The car (`public/car.bin`) was measured from photographs of the same generation of GTI and scaled to VW's published size. `tools/car` builds it and `tools/pack_car.mjs` packs it; the commands are at the top of that file. Wheels, trim, badges and proportions were then checked against Jeremy's own car. The number plate is made up, and no photos are stored here.
- `src/sound.js` makes the horn and the optional engine sound. Nothing plays until a visitor asks.
- Keys: arrows or WASD drive, Shift boosts, R races the clock (and restarts), H horn, F flashes the lights, C changes camera, L changes the light color, M turns engine sound on, 1 to 3 pick the scene, and K opens the menu that lists them all.
- `public/share.jpg` is the link preview image.
