# Toaster Studio

Describe an app in plain words, try it on a virtual PlayDeck, put it on yours. By [Toasty Gear](https://www.toastygear.com/).

Not released yet: the firmware builds and its engine is tested on a computer, but it hasn't run on a real PlayDeck.

| Folder | What's in it |
|---|---|
| [`workflow/`](workflow) | `app-api.md`, the guide Claude writes apps from. `generate.js`, the steps from idea to app. `check.js`, the test every app goes through |
| [`runtime/`](runtime) | The virtual PlayDeck for a web page (`fonts.js`, `icons.js`, `runtime.js`, `player.js`) and the USB installer (`install.js`) |
| [`web/`](web) | The script and styles of the [Studio page](https://www.toastygear.com/pages/studio). The shop loads them from one pinned commit |
| [`library/`](library) | The library under the Studio: its server (a Cloudflare Worker that keeps its own data), the screen for approving apps, and `section.html`, the markup for the shop page |
| [`examples/`](examples) | Apps to start from, all made by typing one line on the Studio page |
| [`tools/`](tools) | `assets.py` makes the fonts and icons, for the page and for the device |
| [`firmware/`](firmware) | Runs the apps on a PlayDeck. Needs [PlatformIO](https://platformio.org/): `pio run -d firmware` |
| [`test/`](test) | Runs every app on the device's engine and on the browser's, and compares the screens |

```
npm install
npm test        # needs gcc and g++
```

How it fits together: [docs/how-it-works.md](docs/how-it-works.md).

The PlayDeck itself, its hardware and its music and Playdeck AI firmwares are in [TG2025/Play_Deck](https://github.com/TG2025/Play_Deck).

## License

[MIT](LICENSE). Duktape has its own [license](firmware/lib/duktape/LICENSE.txt), also MIT. The letters on the screen are [Inter](licenses/Inter-OFL.txt) (SIL Open Font License), the icons are [Phosphor](licenses/Phosphor-MIT.txt) (MIT). Toaster Studio is an independent product, not made or endorsed by Anthropic.
