# 🎱 Crazy Pool

**8-ball pool where every round spins a new crazy mutator.** Black holes, meteor showers, portals, multiball, light-cycle walls, time machines, tornadoes and 130+ more. Built for [CrazyGames](https://www.crazygames.com) with the CrazyGames HTML5 SDK v3 already integrated.

## How a match works

1. The game loads **straight into a match** against the next opponent on the Chaos Ladder. There are no menus until you leave or finish a match.
2. **Every round** starts with a slot-machine **Mutator Spin**.
3. **Player 1 takes their turn** with that mutator. As in normal pool, a player keeps shooting while they legally pot their own balls.
4. **Player 2 then takes their turn with the same mutator.**
5. Only after both turns does the next mutator spin.
6. Every 4th round is a **CHAOS ROUND** with two mutators stacked (every 3rd round from round 10). The rare mythic **TRIPLE CHAOS** stacks three more on top.
7. Standard 8-ball rules: pot your group (solids or stripes), then sink the 8.

## Features

- **139 mutators** in 5 rarities (Common → Mythic). Each one has its own visuals, and almost all of them change the physics or the rules.
- **Spin odds favour the spectacle.** Each mutator is weighted by its rarity *and* a spectacle score (`src/mutators/index.js`). Roughly per spin: Common 9%, Rare 24%, Epic 36%, Legendary 26%, Mythic 4.5%. The most visual mutators make up about 60% of spins, a Legendary or better is guaranteed at least every 4th round, and the second mutator in a chaos round is always Epic or better.
- **Photoreal 3D renderer (Three.js):**
  - Clear-coated resin balls with undistorted numbers drawn per pixel.
  - Woven cloth with sheen and fibre normals, lacquered wood rails, mother-of-pearl diamonds.
  - Three-lamp soft shadows, HDR reflections, bloom, ACES tone mapping.
  - A moody pool-hall room with neon signs.
  - Dynamic resolution keeps the frame rate smooth.
- **Spin-aware physics:** sliding/rolling friction, draw, follow and english, cushion throw, jump shots, airborne balls.
- **AI opponents** that simulate candidate shots through the real physics with the active mutator. They adapt to every mutator automatically, then add human-like error.
- **The Chaos Ladder:** 12 rivals with their own personalities and trash talk, ending in a boss, *The Mutator King*.
- **Progression:**
  - XP and levels, coins, and a shop for cues, cloths and ball sets.
  - Mutator Codex (collect them all).
  - Daily login rewards, 3 daily quests and 22 achievements.
  - Win-streak bonuses and Chaos Crates with variable rewards.
- **Juice:**
  - Trick-shot detection (bank, combo, kick, long pot, multi-pot) with style points.
  - Pocket-cam slow motion on the deciding 8-ball and "SO CLOSE!" near-miss feedback.
  - Screen shake, hit-stop flashes, particles and haptics.
  - A procedural soundtrack that adapts to tension and changes style per mutator.
- **Modes:** Ladder, Quick Match, local 2-Player (hot-seat), and **Daily Chaos** (seeded daily mutator gauntlet with double coins).

## Controls

| | Desktop | Mobile |
|---|---|---|
| Aim | Move the mouse | Drag on the table |
| Fine aim | Mouse wheel / ← → (Shift = finer) | Fine-aim wheel on the left |
| Shoot | Click, drag back, release (or the power bar) | Pull the power bar down and release |
| Spin | Click the cue-ball widget (bottom left) | Same |
| Ball in hand | Drag the cue ball | Drag the cue ball |
| Mutator powers (brake, force push…) | Click / Space during the shot | Tap during the shot |
| Pause | Esc / P / pause button | Pause button |

## CrazyGames SDK integration

`src/sdk.js` wraps the v3 SDK (`https://sdk.crazygames.com/crazygames-sdk-v3.js`):

- `SDK.init()`. If the SDK is missing (localhost or another host), the game runs standalone with safe fallbacks.
- `game.loadingStart()` / `loadingStop()` around boot.
- `game.gameplayStart()` / `gameplayStop()` on play, pause, menus and ads.
- `game.happytime()` on wins and Legendary/Mythic rolls.
- `ad.requestAd('midgame')` at natural breaks between matches (rate-limited).
- `ad.requestAd('rewarded')` for **Double Rewards** and **Double Daily Reward**.
- Audio is muted while an ad plays, and `game.settings.muteAudio` is respected through the settings listener.
- **All progress is saved through the CrazyGames Data module (`SDK.data`).** That covers XP, coins, cosmetics, the mutator collection book, ladder rank, streaks, quests, achievements and settings.
  - Writes are throttled, and flushed at the end of a match and whenever the tab is hidden or closed.
  - If a player logs in mid-session, their account's progress is loaded. If the account is empty, the guest progress carries over.
  - Old `localStorage` saves are migrated once. `localStorage` is only used when the game runs outside CrazyGames.
- `user.getUser()` uses the player's CrazyGames username.
- Arrow keys and Space don't scroll the page, and the right-click menu is disabled.

## Develop & build

```bash
npm install
npm run dev                # local dev server
npm run build              # production build -> dist/ (multi-file)
npm run build:crazygames   # single self-contained index.html + upload zip -> crazygames-upload/
```

**For CrazyGames, upload `crazygames-upload/crazy-pool-crazygames.zip`.** It contains a single `index.html` with all JS, CSS and fonts inlined. The only external reference is the CrazyGames SDK script tag. See `crazygames-upload/UPLOAD.md` for the upload steps and the two gameplay videos (1920×1080 and 1080×1620).

### Debug helpers (dev only)

- `?q=low|medium|high` forces a graphics quality.
- `?debug&autoplay` makes the AI play both sides.
- `?debug&nostart` boots without starting a match. Then `__app.debug.testMutators(__app)` stress-tests every mutator.
- `new __app.debug.Director(__app)` gives scripted, frame-stepped scenes used to record the promo videos.
- `?speed=4` speeds up game time.

## Project layout

```
src/
  physics/   world.js (spin-aware engine, cloneable for AI), table.js (geometry)
  render/    renderer, photoreal table/balls/cue/room, FX engine, post-processing
  game/      match flow (rounds/visits), 8-ball rules, AI, input
  mutators/  framework (scoped auto-cleanup contexts) + 6 mutator packs
  ui/        HUD, slot-machine spinner, menus
  meta/      progression, cosmetics, opponents
  audio/     procedural SFX + generative adaptive music
  sdk.js     CrazyGames SDK v3 wrapper
```
