# Loop school

A five-track loop station in the browser that also teaches live looping, in the style of tabletop loopers like the Boss RC-505.

- Record, overdub, undo, stop and start five synced tracks
- Built-in drums, bass, chords and lead that stay in key, plus the microphone
- Input FX, track FX, fixed or automatic loop lengths, or a first loop that sets the tempo
- Seven short lessons, from the first loop to performing a whole song
- Record the performance and save it as an audio file

It is one file, `index.html`, with no build step and no dependencies beyond web fonts. Loops are saved in the browser on each device.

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
| `Space` | Start or stop all |
| `Z` / `Shift` + `Z` | Undo / redo |

Not made by or connected with Boss or Roland.
