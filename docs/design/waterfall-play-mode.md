# Waterfall play mode (frontend / developer option)

Scope: a frontend and developer option for the synthetic waterfall in `apps/sim` (RANGE /
Spectral classify on the web shell). It is not about EW domain content. The waterfall stays
synthetic, and nothing here adds any real RF capability.

Requested by Geno on Nov 29, 2026: let the waterfall play once, or on a trigger, instead of
looping forever, and keep the result on screen.

## How to switch it

Add `?waterfall=<mode>` to any page that shows the waterfall, for example
`/range?waterfall=start`. The choice is saved in `localStorage` under `an-alq.dev.waterfall`, so
it sticks across pages and reloads. `?waterfall=reset` clears it. With nothing set, users get
`loop`, today's behavior. There is no build-time env default because the repo has no existing
pattern for one, and no Vercel env changes are involved.

Without a saved or URL choice, `prefers-reduced-motion: reduce` gets `once` instead of `loop`.

## Modes

| Mode     | How it plays                                     | Countdown | Final frame persists | Best for                                 |
| -------- | ------------------------------------------------ | --------- | -------------------- | ---------------------------------------- |
| `loop`   | Scrolls continuously (default)                   | No        | n/a (never stops)    | Today's live feel                        |
| `start`  | Start button, then 3-2-1, then one pass          | Yes       | Yes                  | Demos and screen recordings (primary)    |
| `once`   | One pass per round on its own; Replay after      | On Replay | Yes                  | Calm default, battery, reduced motion    |
| `inview` | One pass when ~50% of the canvas is in view; tap | No        | Yes                  | Scrolling pages, a no-click reveal       |
| `hold`   | Scrolls only while pressed or Space is held      | No        | Yes                  | Scrubbing time forward, teaching moments |

`trigger` is accepted as an alias for `start`.

## Start and countdown

- `start` shows a still frame (the round is pre-filled, so it is never blank) and a Start button.
- Pressing Start shows a large, centred 3, 2, 1, about a second each, over the canvas. The numbers
  are also announced in an `aria-live` region, followed by "Playing".
- The waterfall plays one pass (256 rows, about 4 seconds at 60 rows a second), then stops.
- Afterwards the button reads Replay, which runs the same countdown and one more pass. In `once`
  mode the Replay button appears after each automatic pass.
- Under reduced motion the countdown numbers still show, without the scale or fade.

## The result stays on screen

When a pass ends only the animation stops: the `requestAnimationFrame` loop is cancelled and
nothing more is scheduled, which saves battery. The last frame stays on the canvas. It never
blanks, fades or resets. A resize, a theme flip or a WebGL context restore repaints it straight
from the saved row copy that PR #56 added, without starting the animation again.

A new training round brings new data, so the canvas then shows the new round's frame. That frame
is full, never blank. In `once` mode a new round plays one more pass. In the user-driven modes a
pass or hold already under way carries on with the new data; otherwise the new round waits as a
still frame.

## `inview`

An `IntersectionObserver` at a 0.5 threshold plays one pass when the waterfall is about half
visible. Scrolling away and back does not replay. Leaving the page (the tab goes hidden) and
coming back does, and so does a tap or click on the canvas.

## `hold`

The whole canvas is the target. It uses pointer events with pointer capture, so dragging off the
canvas still counts until release. Rows scroll only while the pointer is down. Release pauses,
and what was drawn stays. Keyboard users focus the canvas (it is a `role="button"` with the label
"Hold to play the waterfall") and hold Space. A small "Hold to play" hint fades after the first
use. In this mode the canvas sets `touch-action: none` so a held finger does not scroll the page.
