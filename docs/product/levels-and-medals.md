# Levels, ranks and medals

What a player can earn from the daily puzzle, why the rules are what they are, and what to check before changing them. The code is in `apps/web/src/lib/progression`; both apps draw what the server sends.

## What a player sees

- **XP and levels.** A solve is worth 100 XP. Extras: 25 for a first-guess solve, 25 for no hints, 50 for the third puzzle finished in a week, 25 for coming back after two or more days off. Finishing without a solve is worth 25. Medals add their own XP. The first four levels cost 100, 150, 200 and 250 XP so the first week shows progress. Every level after that costs 300, and levels never end or reset.
- **Ranks.** Fourteen, from Curious mind at level 1 to The Rebuzzler at level 365. Each rank adds a dot to its emblem.
- **Medals.** 53 on 13 ladders, in bronze, silver, gold and diamond (25, 50, 100 and 250 XP).
- **Hidden medals.** Eleven, shown only as riddles until found (50 XP each). Riddles are sent to the apps; names and rules are not.
- **Nearly impossible medals.** Seven, with real rules and no luck. They give a mark, not XP, so nobody needs one to rank up.

The medal count covers the ladders only, so a full count always means The Full Set.

## The moment

A new rank, a hidden find, or a medal of gold and up is offered as a full screen. Bronze and silver are rows on the result.

- The player opens it. Nothing takes over the screen by itself, and the button never covers the answer.
- At most one per puzzle. If several things land together, the rarest is the full screen and the rest are listed inside it.
- Left unopened, it is offered until one more puzzle is done. After that it is a row.
- After a miss the button is still there, with no sound or confetti.
- Reloading never plays it again: the server keeps how far the player has been shown.

## Rules that must hold

1. **The server works everything out from stored puzzles.** Every read replays the history, so a missed write repairs itself and no client can claim XP.
2. **Nothing earned is taken away.** Medals from the first catalogue that no longer exist are kept and shown as retired. A one-off credit stops an older level from dropping.
3. **A medal id is permanent.** It is what the unlock is stored under. Change a name freely; never reuse an id.
4. **The rule of a nearly impossible medal does not change once players can earn it.**
5. **A ladder run never asks for more than 30 in a row.** One slip should not cost more than about a month.
6. **Leaving a puzzle after a wrong guess ends a run,** so quitting can't save one. A day off doesn't.
7. **Every goal says plainly what counts,** and a goal with spare days says how many are left.
8. **Nothing here is for sale,** and sharing earns nothing.

## The nearly impossible seven

| Medal | What it asks |
| --- | --- |
| The Perfect Seven | Every puzzle from Monday to Sunday on the first guess, without a hint |
| The Clean Thirty | First-guess solves for 30 days, with 3 spare days |
| Flawless Month | A whole calendar month within three guesses, without a hint |
| The Unaided Hundred | Solves within three guesses and without a hint for 100 days, with 10 spare days |
| The Long Game | A flawless week, in 26 different weeks |
| Puzzle Legend | 1,000 daily puzzles solved |
| The Full Set | All 53 ladder medals |

### How rare they are, on paper

Simulated share of players holding each medal after 1, 2 and 5 years. **The player types are guesses, not Rebuzzle data.** "Keen" plays 94% of days, solves 83% within three guesses (42% on the first) and opens a hint on 12% of puzzles. "Expert" plays 98%, solves 92% (62% on the first) and opens a hint on 3%.

| Medal | Keen | Expert |
| --- | --- | --- |
| The Perfect Seven | 3, 8, 20% | 77, 93, 100% |
| The Clean Thirty | 0, 0, 0% | 4, 11, 23% |
| Flawless Month | 0, 0, 0% | 17, 37, 69% |
| The Unaided Hundred | 0, 0, 0% | 97, 100, 100% |
| The Long Game | 0, 0, 13% | 9, 100, 100% |
| Puzzle Legend | 0, 0, 100% | 0, 0, 100% |
| The Full Set | 0, 0, 0% | 0, 3, 54% |

The same model gives a regular player about 4 full screens in the first two weeks, then fewer than one a fortnight.

**Before launch,** run the engine over real histories and compare. If a "nearly impossible" medal turns out to be common, raise its target then, because rule 4 applies from the day it ships.

## Why it works this way

| Choice | Evidence |
| --- | --- |
| Spare days on the hardest goals, named up front | In a four-week step trial, a seven-day goal with two named skips was met on 4.00 days a week, a strict seven on 2.83 and a plain five on 3.11 ([Sharif and Shu, 2021](https://anderson-review.ucla.edu/wp-content/uploads/2021/03/Sharif-Shu_EmergencyReserveFailure_OBHDP2019.pdf)) |
| 25 XP for coming back | A small bonus for returning after a missed workout did best of 53 programmes tried on 61,293 gym members: 27% more visits than a placebo. The authors say their top results are probably inflated ([Milkman and others, 2021](https://doi.org/10.1038/s41586-021-04128-4)) |
| Fewer medals with plain rules, not a badge for everything | Of 6,916 people who earned a badge on Stack Overflow, over 40% did not change what they did ([Hoernle and others, 2020](https://arxiv.org/pdf/2002.06160)) |
| Nothing shows until the puzzle is over, and the player opens the full screen | Interruptions in the middle of a task caused 31% to 106% more annoyance and twice the errors of the same ones between tasks ([Bailey and Konstan, 2006](https://interruptions.net/literature/Bailey-CHB06_1.pdf)) |
| No run of 100 | Someone who succeeds nine times in ten would wait about a thousand years, on average, for a hundred in a row. Ninety good days out of any hundred is near certain within a year |

## Not now

Considered and left out. Each is a fair next step if players ask for it.

- A prestige mark every 25 levels that resets nothing
- 50 XP instead of 25 for finishing without a solve
- Two saved days off instead of one a week
- Switches to turn off full screens or hide the streak
- How rare each medal really is, once there are enough players to measure it
- Game Center

Resetting levels, buying progress, XP multipliers and time-limited medals are ruled out, not postponed.
