# Loop school

A five-track loop station in the browser that teaches you live looping, in the style of tabletop loopers like the Boss RC-505.

**Play it: <https://leemark.github.io/loop-school/>**

![Loop school](icons/share.png)

## What it does

- **Loops:** record, overdub, undo, stop and start five synced tracks. Loops can repeat, play once, or swap with another track for a verse and chorus.
- **Sounds:** fifteen built-in drum, bass, chord and lead sounds that stay in key, plus the microphone.
- **FX pad:** slide for filter and echo, or down to repeat the beat faster and faster.
- **Nine lessons,** from the first loop to performing a whole song, and six starter songs to build part by part with the notes lit up.
- **Song plans** that tell you what to start and stop, and a look back at the shape of what you played.
- **Save, share, export:** songs save on the device, a link carries the loops with it, and a download gives you WAV loops and MIDI for Ableton or any other DAW.
- **Works offline** once opened, and can be added to a phone's home screen.

## Files

No build step and no dependencies.

| File | What's in it |
| --- | --- |
| `index.html`, `app.css` | The page and its three layouts: portrait, landscape and desktop |
| `js/sound.js` | The synthesised sounds and the signal path |
| `js/engine.js` | Clock, tracks, recording, undo, FX pad, microphone |
| `js/songs.js` | Starter songs, saving, share links, WAV and MIDI export |
| `js/teach.js` | Lessons, song plans, suggestions and the demo |
| `js/ui.js` | Everything on screen, and start-up |
| `sw.js` | Offline support |

After changing a file, raise the `?v=` number in `index.html` and `sw.js` (and `CACHE` in `sw.js`) so browsers fetch the new one.

## Run it locally

The microphone needs `https` or `localhost`:

    python3 -m http.server 8000

Then open <http://localhost:8000>.

## Keyboard

| Key | Action |
| --- | --- |
| `1` to `5` | Press a track's disc |
| `Shift` + `1` to `5` | Stop a track |
| `A` to `K` | Play the pads |
| `Space` | Start or stop everything |
| `Z` / `Shift` + `Z` | Undo / redo |

Not made by or connected with Boss or Roland.
