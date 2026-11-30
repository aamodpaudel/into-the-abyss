# Into the Abyss
### the nihilist who never left the temple
https://aamodpaudel.github.io/into-the-abyss/
An autoethnographic web game by **Aamod Paudel**, based on my portfolio *The Nihilist Who Never Left the Temple: Four Philosophies, One Starting Point*.

You start in Belbas, Nepal, carrying a cycle across the icy Rohini river. Then you dive into the questions that never left me: *Why do we exist? Who am I? Why do we suffer? Why is there something rather than nothing?* You fall through one world after another. Every world asks the same questions, and every world gives a different answer.

| World | What you meet | Its answer | Source |
|---|---|---|---|
| The Surface: Belbas | the Rohini river, the temple, the road to Butwal | the questions are born | my story |
| I · Hinduism | temples, diyas, lotus, trishul, Krishna's flute, Nataraja's ring of fire, my grandfather at the havan | *Ayam Ātmā Brahma*: the Self is Brahman, eternal | Dasgupta (1922) |
| II · Buddhism | kung-fu monks, meditators, prayer flags, a stupa, falling worries you must let go of, the Buddha under the bodhi tree | Anātman: suffering comes from clinging to an "I" | Siderits (2023) |
| III · Science | black holes that pull you in, atoms, galaxies, equations, my lockdown laser-and-hair experiment | how, not why; light is both wave and particle | my lockdown lab |
| IV · Nihilism | darkness, your light fading, questions crumbling into binary | "What if there is none?"; a crisis, not an ending | Nietzsche, Elman (1983), Aho (2023) |
| V · Absurdism | Sisyphus and the boulder, climbing out of the abyss | "One must imagine Sisyphus happy." | Camus (1942) |
| VI · The Temple and the Laboratory | meditating between both | "I can be in both." | my conclusion |

## Controls
- **← →** (or A/D): walk, steer, push
- **SPACE** (or Enter): act, dive, let go of worries, breathe and meditate
- **Touch:** tap or hold the left side, right side or middle of the screen
- **N** skips to the next world, **R** restarts, **M** mutes

Full playthrough: about 4 minutes. No fail states.

## URL options
- `?demo` plays itself (useful when presenting)
- `?ch=3` starts at a given scene (0 title, 1 Belbas, 2 Hinduism, 3 Buddhism, 4 Science, 5 Nihilism, 6 Absurdism, 7 Temple and Lab, 8 credits)
- `?record` plays itself and records the canvas and audio (used to make the video)

## Deploy on GitHub Pages
1. Create a new public repository on GitHub (for example `into-the-abyss`).
2. Push this folder:
   ```
   git remote add origin https://github.com/<your-username>/into-the-abyss.git
   git push -u origin main
   ```
3. In the repository, open **Settings → Pages**, set **Source: Deploy from a branch**, choose **main** and **/ (root)**, then save.
4. After about a minute the game is live at `https://<your-username>.github.io/into-the-abyss/`.

It's plain HTML, CSS and JavaScript with no build step. Graphics are drawn on a canvas, and the music and sound are generated in the browser.

## Works cited
- Aho, K. (2023). Existentialism. *Stanford Encyclopedia of Philosophy*.
- Camus, A. (1991). *The Myth of Sisyphus* (J. O'Brien, Trans.). Vintage. (Original work published 1942)
- Dasgupta, S. (1922). *A History of Indian Philosophy* (Vol. 1). Cambridge University Press.
- Elman, B. A. (1983). Nietzsche and Buddhism. *Journal of the History of Ideas, 44*(4), 671–686.
- Siderits, M. (2023). Buddha. *Stanford Encyclopedia of Philosophy*.
