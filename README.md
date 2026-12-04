# Chess Brains

A self-contained, offline chess app. Play against either neural network or
watch the two networks play one another. No install, account, or internet
connection is required.

Because browsers restrict JavaScript modules opened directly as files, start a
local-only web server from this folder:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`. The app and its assets are served only from
your own computer.

## Windows desktop app

To run it as a desktop app during development, install Node.js and run:

```sh
npm install
npm start
```

To build a Windows installer and a portable `.exe`:

```sh
npm run dist:win
```

The executables are written to `dist/`. The portable app is a single `.exe`;
the installer creates a normal Windows app shortcut. You can also use GitHub's
**Actions → Build Windows app → Run workflow** to build on a Windows runner
and download both executables from the workflow artifacts.

## Play and learn

- Choose **Play a brain** to play as White or Black against the other network.
- Choose **Brain vs brain** and start a game to watch both networks play and
  learn from the result.
- Pick one of five thinking speeds. **5** uses the largest search budget and
  makes moves without an added wait. Search runs in a background worker so the
  board stays responsive.
- The networks begin with randomly initialized weights. They have no opening
  book, pretrained weights, piece-value table, or external game data. Their
  small neural networks learn position values from locally played game
  outcomes. A bounded search explores legal moves from the current position;
  self-play adds a small, gradually reduced amount of exploration to vary games.
- Learning reuses a bounded replay of recent positions, with outcome rewards
  discounted slightly by distance to the result. Draws remain neutral. The
  replay and learned weights are stored in this browser's local storage.
  **Reset both brains to zero** clears them and starts over.
- **Game Stats** tracks wins, draws, and losses for each brain, plus self-play
  and human games. Stats are saved locally and start tracking from this version.

The board follows standard chess piece placement and rules, including check,
checkmate, castling, en passant, promotion, stalemate, the 50-move draw, and
insufficient material.

## Tests

Run the chess rules and neural-network tests with Node.js:

```sh
npm test
```