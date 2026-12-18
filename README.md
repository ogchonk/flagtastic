# Flagtastic

Turn an SVG into a 3D heart, a 3D balloon or a flag on a pole, right in your browser. Nothing is uploaded.

Live: https://robbychoate.com/tools/svg-to-flag-maker/

## Run it

```
npm install
npm run build   # writes dist/
npm test        # unit tests
```

Serve `dist/` from any static server. `tests/browser/check.mjs` drives the built page in Chrome or WebKit through
Playwright; see the top of that file for its settings.

## License

The code is MIT. The flag artwork in `src/app/flags/` and `src/app/made/` is © Robby Choate and is not covered by the
license.
