# Crazy Pool — CrazyGames upload kit

| File | What it is |
|---|---|
| `crazy-pool-crazygames.zip` | **Upload this.** Contains a single self-contained `index.html` (game code, styles and fonts all inlined). |
| `index.html` | The same file unzipped, so you can test it locally by opening it in a browser. |
| `videos/crazy-pool-landscape-1920x1080.mp4` | Landscape gameplay video (16:9, 1920×1080, 20 s, H.264, no audio). |
| `videos/crazy-pool-portrait-1080x1620.mp4` | Portrait gameplay video (2:3, 1080×1620, 20 s, H.264, no audio). |

## Uploading

1. In the CrazyGames Developer Portal, create the game and pick **HTML5** as the type.
2. Upload `crazy-pool-crazygames.zip`. `index.html` is at the root of the zip, so no folder needs to be selected.
3. Upload the two videos in the media section: the landscape video for the landscape slot and the portrait video for the portrait slot.
4. Run the **Preview / QA tool**. The game boots straight into a match. The SDK reports `environment: crazygames` there, and ads, gameplay events and data saving go through the SDK.

## SDK integration

- **SDK v3** is loaded by the only external tag in the file: `https://sdk.crazygames.com/crazygames-sdk-v3.js`.
- **Progress saving goes through the CrazyGames Data module (`SDK.data`):**
  - It saves XP, level, coins, unlocked and equipped cosmetics, the mutator collection book, ladder rank, stats, daily streak, quests, achievements and settings.
  - Writes are throttled to at most one every 3 seconds, with a trailing write. They are flushed immediately at the end of a match and whenever the tab is hidden or closed.
  - If a player logs in mid-session, the game reloads the account's progress. If the account is empty, the guest progress carries over.
  - A save left in `localStorage` by an older build is migrated into `SDK.data` once.
- `loadingStart/Stop`, `gameplayStart/Stop` and `happytime` (wins, Legendary/Mythic spins) are all called.
- Midgame ads run between matches and the game never shows an ad on start. Rewarded ads drive *Double Rewards* and *Daily Reward ×2*. Audio is muted while an ad plays.
- The `settings.muteAudio` setting is respected, and the player's CrazyGames username is used.

Rebuild this folder from source with `npm run build:crazygames`.
