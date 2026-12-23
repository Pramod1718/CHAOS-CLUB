# CHAOS CLUB

A responsive 3D browser party-game prototype built with Three.js and Vite.

## Run locally

Install Node.js 22 or newer, then run:

```sh
npm install
npm run dev
```

Open the local URL printed by Vite.

## Character selection

Choose one of three toy characters, then select a suit colour from coral, blue, purple, or lime. The selected toy appears on a rotating 3D showroom podium with an idle animation and character description before the match. Your selection appears in the arena and is kept for the current browser session.

## Mini-games

Choose a mode from the start screen:

- **Don't Fall!** Stay on the floating tile arena for 45 seconds while warning tiles disappear and return.
- **Dodge Everything!** Avoid rolling hazards that cross the arena. Jump over them and survive for 45 seconds. Hazards become more frequent as the round continues.

### Controls

- Desktop: WASD or arrow keys to move, Space to jump, Shift to dash.
- Gamepad: connect a standard browser-supported controller and use the left analog stick to move. Keyboard and touch controls remain available.
- Mouse: drag inside the game view to rotate the camera.
- Mobile: virtual joystick to move, JUMP and DASH touch buttons. Use the PAUSE button to pause, resume, restart the round, or return to the menu.
- Pause: press Escape or P on desktop, or tap PAUSE on touch devices. The timer and hazards freeze until you resume.

## Match HUD

A slim progress bar tracks the remaining round time. The dash indicator shows when dash is ready, locked during the countdown, or recharging after use. The mobile DASH button is disabled while the ability is unavailable.

## Round flow

Each match begins with a 3-2-1-GO countdown. The 45-second survival timer and hazards start only after GO, and jump/dash inputs are locked during the countdown. The result screen reports survival time, the highest tile wave reached or hazards dodged, and the best survival time for the current page session.

## Visual effects

Jumping and landing now produce small particle bursts, dashing leaves a short trail, disappearing tiles break into warm particles, and hazard collisions create an impact burst. The toy mascot leans into a dash and briefly squashes on landing. Effects use shared geometry and a capped particle pool to keep the scene lightweight.

## Sound and effects

The game creates its own short arcade sound effects with the Web Audio API, so no external audio files are required. Jumping, dashing, tile warnings and drops, hazards, dodges, and round results each have feedback sounds. A soft synthesized ambient tone plays during a round. Use the SOUND ON / SOUND OFF control in the HUD to mute or restore all game audio. Audio starts only after you press the play button, in line with browser audio policies, and pauses with the game.

## Checks

- `npm test` runs the game-rule unit tests.
- `npm run build` creates the production bundle.

This is a browser game prototype with a networked party lobby server. The lobby supports room creation, room codes, ready status, and up to eight players. Live gameplay synchronization, accounts, matchmaking, leaderboards, and server-saved progression are not implemented.


## Local progression

Completed rounds award Club XP based on survival time, with a bonus for winning. GOLD unlocks at 35 XP and MINT unlocks at 75 XP. XP is stored locally in the current browser using localStorage, so it stays on that device and is not synced to an account or other devices. The original four suit colours remain available from the start.


## Club achievements

Five local achievements track your play history: finish your first round, play five rounds, win three rounds, survive a complete 45-second round, and earn 100 Club XP. Newly earned achievements are announced on the results screen. Achievement progress is stored with Club XP in the current browser and is not an online leaderboard or synced account.


## Daily challenge

A UTC-date-based daily challenge rotates between completing a round, surviving at least 30 seconds, and winning a full round. Progress is stored locally in the browser and awards 20 bonus Club XP once per challenge day. It is not synchronized across devices.


- **Speed Madness:** collect 12 floating golden energy orbs around the arena before the 45-second timer expires.


- **Freeze!:** move while the signal says MOVE, then stop completely when FREEZE appears. A movement input during a freeze ends the round. Survive for 45 seconds to win.


- **Memory Mayhem:** watch a sequence of four glowing pads, then repeat it using the on-screen pads or keyboard keys 1–4. Each completed pattern adds another step, up to eight. A wrong pad ends the round; survive the 45-second timer to win.


- **Grab the Loot:** collect floating treasure around the arena before the 45-second timer ends. Coins are worth 1 point, loot bags 3 and treasure chests 5. Reach 18 points to win. Up to four treasures appear at once.


## Party lobby preview

The Party Lobby now uses a dedicated Node.js WebSocket server. It supports six-character room codes, sanitized player names, up to eight participants, server-managed ready state, room closure, and disconnect cleanup. The server is authoritative for lobby membership and host-controlled match start. Every party member receives the same future start timestamp and match seed, so the countdown and round clock begin together and seeded event choices can be reproduced locally. The server also ends the shared 45-second match clock and broadcasts a `MATCH_TIME_UP` event; clients use that event to close any round still in progress. Player position and facing updates are relayed to other room members, and remote toy avatars are interpolated locally. The server now rejects out-of-arena coordinates and implausible movement jumps, then sends the last accepted position back to the client for correction. Arena physics, collisions, pickups, and round results are still evaluated independently on each device, so this remains an early multiplayer prototype rather than a fully authoritative competitive match.\n\nRun `npm install`, then start the game and lobby server in separate terminals: `npm run dev -- --host 0.0.0.0` and `npm run server`. The browser connects to the lobby server on port 3001. For phones on the same Wi-Fi, open the Vite network URL and ensure the phone can reach the PC on port 3001. Allow Node.js through the Windows firewall on your private network if prompted. Public internet play requires hosting the WebSocket server with a secure `wss://` endpoint; no hosting or deployment has been performed.


## Shared party hazards

In networked **Dodge Everything!** rooms, the server schedules each rolling hazard and broadcasts one shared lane, direction, speed, sequence ID, and spawn timestamp to every player. Clients use the timestamp to compensate for message arrival delay. Solo rounds continue to generate hazards locally. Collision detection and hazard-dodge scoring are still client-side and are not yet authoritative.


## Shared Speed Madness pickups

Networked **Speed Madness** rooms now receive server-created golden orbs. All players get the same pickup IDs and grid positions. A collection request is accepted only once and only when the server's last accepted player position is close enough to that orb. The server broadcasts the shared collection count, schedules replacements up to the 12-orb target, and declares the player who collects the twelfth orb as the winner. Solo Speed Madness remains locally simulated.


## Shared Don't Fall tile waves

In networked **Don't Fall!** rooms, the server selects each wave's tile IDs and broadcasts one shared warning event with the same wave number and warning timestamp to every player. Clients use that timestamp to align the warning and disappearance animation despite small message delays. Tile recovery is aligned to the original drop time as well, including when an event arrives late. When a player falls below the arena's fall threshold, the client reports the final coordinates and the server checks the arena bounds, fall threshold, and movement distance before marking that player eliminated. The server tracks remaining players, ends the round when one or fewer remain, and broadcasts the winner list. If the shared timer expires first, the server declares the remaining players winners. This is a server-validated elimination flow, but the client still runs the local tile physics, so it is not yet fully cheat-proof. In **Dodge Everything**, the server stores each shared hazard's path and checks accepted player movement against the hazard's calculated position and jump height. A confirmed hit eliminates that player; the server ends the round when one or fewer remain or when the shared timer expires, then sends the same winner list to everyone. The client waits for that server decision instead of ending a networked round on its local collision prediction. Solo rounds continue to use local results.


## Server-authoritative Freeze!

Networked **Freeze!** matches now receive synchronized MOVE and FREEZE signals from the room server, including a shared phase number, start timestamp, and duration. The server alternates randomized movement and freeze windows for every player. When a FREEZE phase begins, it records each remaining player's accepted position. Movement beyond the small allowed tolerance, including jumping or dashing, causes server-confirmed elimination. The server broadcasts eliminations and the same winner list to everyone, ending the match when one or fewer players remain or when the shared round clock expires. Solo Freeze! continues to use its local signal and input checks.


## CrazyGames HTML5 submission preparation

The Vite build is configured for relative asset paths so it can run from CrazyGames' game-specific iframe URL. The CrazyGames HTML5 SDK v3 is loaded before the game module and initialized safely when the platform is available.

Implemented platform hooks:

- Gameplay starts when the round countdown reaches GO, stops on pause, round end, or return to menu, and starts again on resume.
- The CrazyGames `muteAudio` setting takes priority over the in-game sound toggle.
- Wins can trigger the platform's optional `happytime()` celebration.
- When the CrazyGames Data module is enabled in the Developer Portal, existing local progression is migrated once and future XP/daily challenge saves use that module. If Progress Save is not enabled, the game safely falls back to browser storage.
- Online Party Lobby is hidden in production builds unless `VITE_PARTY_SERVER_URL` is configured. Local development still uses the local port 3001 lobby server. The current game does not include a publicly hosted multiplayer backend, so the CrazyGames build is a playable solo arcade game until a secure WebSocket endpoint is provisioned.

### Build the upload package

1. Run `npm install`.
2. Run `npm test`.
3. Run `npm run build`.
4. Zip the **contents of the `dist` folder**, not the outer project folder. The ZIP must have `index.html` at its root.
5. Upload the ZIP through the CrazyGames Developer Portal and test it in the platform Preview / QA tool before submitting for review.

For Full Launch, enable the CrazyGames Progress Save option because the game uses the SDK Data module. Review the portal's QA results and current SDK requirements before requesting Full Launch. This repository change does not submit the game, guarantee acceptance, or enable ad monetization. Ads are not currently requested by the game.

### Optional online party server

To show the Party Lobby in a production build, configure `VITE_PARTY_SERVER_URL` to a publicly reachable secure WebSocket URL beginning with `wss://`, then rebuild. Do not use the local `:3001` URL in a hosted game. The server must be hosted separately and tested with multiple browsers before enabling the button.
