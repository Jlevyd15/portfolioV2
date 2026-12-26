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
- The car body (`public/car.bin`) is a stand-in shaped in code by `tools/shape_car.py` and packed by `tools/pack_car.mjs`.
- `public/share.jpg` is the link preview image.
