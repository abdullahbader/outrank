# 05 — Game Flow and State Machine

## Phases

```
lobby ──start──▶ question ──(ranks 1–10 all claimed | host ends it)──▶ results ──next_question──┐
                    ▲                                               │                       │
                    └───────────── next regular or tie-breaker ◀────┘                       ▼
                                                                                        finished
pause/resume can wrap any playing phase; end_game jumps to finished from anywhere.
```

## A turn

```
answer awaited (attempt 1)          player may switch on Wild
   ├─ host taps rank r (unclaimed) → claim r, points = base(r) × (Wild? 5 : 1)
   │     ├─ Streak available and answers remain → Streak decision
   │     │     ├─ player taps Use Streak → answer awaited (attempt 2), may switch on Wild if unused
   │     │     │     ├─ correct → claim, add points, turn ends
   │     │     │     └─ wrong / claimed / skipped → cancel attempt-1 points (answer stays claimed), turn ends
   │     │     └─ player taps Done / host taps Next player → turn ends
   │     └─ otherwise → turn ends
   ├─ host taps Wrong / Already claimed → 0 points (Wild used up if on), turn ends
   └─ host taps Skip → 0 points (Wild returned), turn ends
```

## Scoring table (the only one)

| Rank | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Points | +1 | +2 | +3 | +4 | +5 | +6 | +7 | +8 | +9 | **+20** | **−11** | **−12** |

Wild multiplies by 5 (negative too: rank 11 → −55).

**11 + 12 combo:** one player holding both rank 11 and rank 12 in a question scores a fixed +20 for the pair (instead of −23); Wild does not multiply it.

## How long a question lasts

Turns go round the table in order, lap after lap (A, B, C, A, B, C, …). The question ends when every
positive answer (ranks 1–10) has been claimed, or when the host taps **End this question** (two taps,
so it is not hit by accident). Ranks 11 and 12 can stay unclaimed.

## End of a question

1. Reveal the full ranking to everyone.
2. Rotate the order: the first player moves to the end.
3. Decide what is next:
   - endgame not triggered → next regular question;
   - endgame triggered (someone reached 100 at any point) or this was a tie-breaker → among the
     contenders (everyone, or the tie-breaker's players) take the top score: one player → **winner**;
     several → **tie-breaker** with only them;
   - no questions left → finished on current scores (tied top players share the win).
4. The host taps Continue. Results stay on screen until then, so the host can still fix mistakes.

## Corrections

`void_attempt` marks an answer void: its points and claim disappear, Wild/Streak it used come back,
a Streak failure it caused is undone, and the endgame trigger is re-checked if that answer caused it.
With `replayTurn` (only for the most recent answer of the current question) the turn goes back to
that player. Every correction is an event in the audit log with the host as actor.

## One-phone game (host runs everything)

Chosen on the New game screen ("One phone, I run it"). Everyone sits in one room; only the host's
phone is used.

- The host types each player's name in the lobby (`POST /games/:id/players`). Nobody joins with a
  code: joining or looking up the code answers `HOST_ONLY_GAME`.
- During a turn the host sees **Wild for <name>** (switch on before ruling) and, when Streak is
  offered, **Use Streak for <name>**. The engine allows the host to play a card only in this mode
  (`config.hostOnly`), and always for whoever is on turn.
- Everything else is the normal game: scoring, laps, tie-breaks, corrections, timers.
- These players are kept out of personal stats (they have no phone of their own).

## Owner's rules from play-testing (2026-11-28)

- **Seating and who starts:** in the lobby the host puts players in the order they sit (arrows, or Shuffle). Turns go round in that order. Each question starts with a random player: everyone starts once before anyone starts again, and nobody starts two questions in a row (`starterFor`, seeded when the game starts).
- **Pass:** the first pass in a question is free; every further pass by the same player in that question costs −1.
- **Zip It (third card):** one per player per game, used on your own turn. The chosen player sits out the rest of that question (their turns are skipped). A player can only be silenced once per game. In a one-phone game the host plays it for the player on turn.
- **Open to everyone:** when everyone is stuck the host opens the question. No turns, no timer, no cards: the host taps who said an answer first on the circle, then taps the answer. Silenced players can't claim.
- **Score to win:** the host picks 25, 50, 75, 100 or 150. The Wild multiplier follows: ×2, ×3, ×4, ×5, ×7 (`wildForTarget`).
- **Play screen:** players sit round a big circle in seating order; the player on turn is highlighted and the card buttons (Wild, Streak, Zip It) are in the middle. The 12 answers show in two columns (1–6, 7–12).
