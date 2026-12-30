# Toaster Studio

One firmware for the PlayDeck that runs small apps that people make by describing them on [toastygear.com](https://www.toastygear.com/).

## Why not a new firmware for every idea

Claude could write a whole firmware each time, but that needs a compiler in the cloud and a couple of minutes a try, can't be shown on a web page, and a mistake can leave the PlayDeck needing a rescue. So there is one firmware that runs small JavaScript apps:

- **Fast.** Installing an app is a few kilobytes over USB.
- **What you see is what you get.** The page and the device run the same functions with the same letters and icons. `test/run.js` compares both screens, pixel by pixel.
- **Safe.** An app has a limited amount of memory and time. When it fails, it stops, the screen says so, and the menu still works.

The price: an app can only use what the firmware offers. That list is in [app-api.md](../workflow/app-api.md).

## From idea to app

| Step | Where | What happens |
|---|---|---|
| 1. Ask | `workflow/generate.js` | The idea, or a change to the app so far, goes to Claude with the guide |
| 2. Check | `workflow/check.js` | The app is played with every key and the knob. Finds mistakes, too modern JavaScript and text that runs off the screen. Also skips half an hour ahead, and tries without a clock. Keeps four screens that differ the most |
| 3. Repair | `workflow/generate.js` | Claude gets the message and fixes its own app, at most twice |
| 4. Polish | `workflow/generate.js` | Claude looks at those four screens as a designer and improves its app with small edits. If that breaks something, the app stays as it was |
| 5. Preview | `runtime/player.js` | The app runs on a virtual PlayDeck, in a Web Worker without network or storage |
| 6. Install | `runtime/install.js` | Over USB, from Chrome or Edge on a computer |

## The screen

320 by 240 pixels, one byte each: a place in a list of 256 colors that starts empty every time an app clears the screen. So an app has the display's 65,536 colors to choose from, and up to 256 at once, in memory for 256. Edges and letters have eight shades. Fades use dots, because the display has few steps in dark colors.

## On the PlayDeck

- Hold the knob for a second for the list of apps. Turn to choose, press to open. The bottom left key, pressed twice, removes an app.
- It keeps up to 12 apps, and what each of them remembers.
- Clock apps get the time from the computer when an app is installed. With Wi-Fi saved, also from the internet after starting and once a day. Wi-Fi is shared with the [other firmwares](https://github.com/TG2025/Play_Deck), so it may be there already. Daylight saving time follows the next time you connect it to the site.
- To go back to music or Playdeck AI, install that firmware from the website.

## Safety

- **Keyboard shortcuts need permission.** The installer asks, and the device refuses `keys` functions in an app without it. Even then they only work while the person is pressing or turning something, and there is no function that types text. An app can't open a terminal and type into it by itself.
- **No network for apps**, on the device or in the preview.
- **Limits:** 24 KB of code, 128 KB of memory, 0.4 seconds per function call, 2 KB to remember.
- An app that makes the device restart isn't started again by itself.

## Commands over USB

One line each, see the comment in [`main.cpp`](../firmware/src/main.cpp): `hello`, `list`, `put`, `d`, `end`, `run`, `remove`, `menu`, `time`, `wifi`. Answers start with `@`.
