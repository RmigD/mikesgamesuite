# Mike's Game Suite

A static, browser-based logic game suite served by an unprivileged Nginx container.

## Games

- **Nonogram** – existing generated picture-logic puzzles.
- **Sudoku** – generated Easy/Medium/Hard boards, digit entry and pencil candidates.
- **Minesweeper** – variable-size minefield, flags, flood reveal and a first-reveal-safe rule.
- **Lights Out** – toggle a cell and its orthogonal neighbours.
- **Hitori** – shade duplicate values; the board checks row/column uniqueness, non-touching shaded cells and white-cell connectivity.
- **Kakuro** – compact 3×3 crossword-sum board with across/down sums and no-repeat validation.
- **Nurikabe** – island/sea shading board with fixed clue cells and connected sea/island checks.
- **Slitherlink** – edge editor with clue-count, degree and single-loop validation.

## High scores (administrator setting)

High scores are controlled only by `site/settings.json`:

```json
{
  "highScoresEnabled": false
}
```

Set `highScoresEnabled` to `true` to enable high scores for **every game** (Nonogram and the logic puzzles). There is deliberately no in-game setting or player control for this option. Edit the file, then redeploy the site.

When it is `true`:

- Solving a puzzle asks for a name (1–20 letters, digits, spaces, `_` or `-`). The name is saved with the time, the difficulty or size, and the puzzle ID.
- The High scores section lists the 10 fastest times for the current game and difficulty, with the name, time, date and a **Play puzzle** link.
- Revealed Nonogram puzzles are never scored, and Restart is locked after a reveal.

## Puzzle IDs and links

Every puzzle has a numeric ID (1–999999) shown on the page. The page address always contains the puzzle, for example:

- `puzzles/?game=sudoku&difficulty=easy&id=12345`
- `nonogram/?size=10&id=777`

Puzzles are generated from their ID with a seeded random generator, so anyone who opens the same link gets exactly the same board. Share a link to challenge someone to the same puzzle.

**Storage limitation:** this is a static site with no application server or database. Scores are stored in each visitor's browser (`localStorage`), so they are not shared between devices and are not tamper-proof. The administrator setting controls whether the UI records and shows scores; it is not an authentication or anti-cheat boundary. A globally shared, authoritative leaderboard would need a backend and database.

## Run locally

```bash
docker compose up -d --build
```

Open http://localhost:8085.

## Files

- `site/common/puzzle.js`: seeded random generator and puzzle ID handling
- `site/common/scores.js`: score saving, the High scores list and the name form
- `site/common/scores.css`: styles for those
- `site/puzzles/`: Sudoku, Minesweeper, Lights Out, Hitori, Kakuro, Nurikabe and Slitherlink (`?game=`)
- `site/nonogram/`: Nonogram (`?size=`)
- `site/settings.json`: the administrator's high-score setting

## Security

- Static files only; no server-side application or database.
- Nginx accepts only GET and HEAD requests.
- Same-origin `fetch` is allowed only so the client can read the administrator's `settings.json`; external connections remain blocked.
- The container remains unprivileged and read-only as configured in the Docker setup.
