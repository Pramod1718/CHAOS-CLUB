# CHAOS CLUB - CrazyGames submission notes

## Suggested listing

**Title:** CHAOS CLUB

**Short description:** Jump into six fast arcade challenges. Dodge hazards, collect treasure, remember patterns, and survive the chaos!

**Full description:**
Welcome to CHAOS CLUB, a colourful 3D arcade party game packed with quick challenges. Choose a mini-game, customize your toy-style character, and see how long you can last. Every round is short, easy to learn, and built for replay.

**Available mini-games**
- Don't Fall!: Stay on the arena while tiles disappear.
- Dodge Everything!: Avoid rolling hazards and survive.
- Speed Madness: Collect all 12 golden orbs before time runs out.
- Freeze!: Move on GO and stay still on FREEZE.
- Memory Mayhem: Watch the glowing sequence and repeat it.
- Grab the Loot: Collect treasure and reach the score target.

Earn Club XP, unlock suit colours, complete achievements, and take on a rotating daily challenge.

**Controls**
- Desktop: WASD or arrow keys to move, Space to jump, Shift to dash.
- Mouse: Drag in the arena to rotate the camera.
- Mobile: Use the on-screen joystick, JUMP, and DASH buttons.
- Pause: Escape or P on desktop, or tap PAUSE on mobile.

**Suggested tags:** 3D, Arcade, Party, Skill, Casual, Multiplayer (only after public multiplayer hosting and QA are complete).

**Platform support:** Desktop browser and mobile browser.

## Submission checklist

### Build and technical checks
- [ ] Run `npm install`.
- [ ] Run `npm test` and confirm all tests pass.
- [ ] Run `npm run build` and confirm the Vite build succeeds.
- [ ] Check the production build at desktop and mobile sizes.
- [ ] Check Chrome and Edge, including a lower-powered device.
- [ ] Confirm the initial download is within CrazyGames' current limits (50 MB maximum for Basic Implementation; 20 MB target for mobile homepage eligibility).
- [ ] Confirm the ZIP contains the contents of `dist/` and has `index.html` at its root.
- [ ] Upload to the CrazyGames Developer Portal and complete its Preview / QA checks.

### CrazyGames SDK
- [x] SDK v3 script loaded before game code.
- [x] Gameplay start/stop events wired to round start, pause, resume, and round end.
- [x] Platform mute setting takes priority over the in-game sound control.
- [x] Existing local progression migrates into SDK Data storage when Progress Save is enabled.
- [ ] In the Developer Portal, enable Progress Save before relying on cloud progression.
- [ ] Verify SDK events and save behavior in the CrazyGames Preview tool.
- [ ] Add SDK ad placements only when ready for Full Launch and after checking the current ad requirements. No external ads are included.

### Covers and preview video
CrazyGames currently asks for three cover images:
- [ ] Landscape: 1920 x 1080 (16:9).
- [ ] Portrait: 800 x 1200 (2:3).
- [ ] Square: 800 x 800 (1:1).

Keep the artwork consistent across all three, show the CHAOS CLUB title, avoid borders and platform logos, and use only original or properly licensed visuals.

Preview video:
- [ ] Landscape 16:9, 1080p.
- [ ] Portrait 2:3, 1080p.
- [ ] 15-20 seconds maximum, 50 MB maximum, no sound.
- [ ] Start with the static cover and show real gameplay, not a misleading mock-up.

## Current limitations to resolve before claiming full multiplayer readiness

The production build hides the Party Lobby unless `VITE_PARTY_SERVER_URL` points to a deployed secure WebSocket service. The repository currently contains the server code, but no public multiplayer server is configured or hosted. Do not enable the Party Lobby in a public submission until the endpoint is deployed and multi-browser matches have been tested.

A successful build and unit tests do not guarantee CrazyGames approval. Final approval depends on the platform's Preview / QA review and game quality requirements.
