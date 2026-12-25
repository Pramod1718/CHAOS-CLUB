import test from "node:test";
import assert from "node:assert/strict";
import { initializeCrazyGames } from "./crazygames.js";

function installSdk(sdk) {
  globalThis.window = { CrazyGames: { SDK: sdk } };
}

test("continues normally when the CrazyGames SDK is not present", async () => {
  globalThis.window = {};
  assert.equal(await initializeCrazyGames(), null);
});

test("rejects unsupported SDK environments without exposing platform features", async () => {
  installSdk({ init: async () => {}, environment: "disabled" });
  assert.equal(await initializeCrazyGames(), null);
});

test("initializes platform settings, storage, and gameplay helpers", async () => {
  const calls = [];
  let settingsListener;
  const storage = {
    getItem: (key) => key === "__chaos_club_storage_check__" ? null : "saved",
    setItem: (key, value) => calls.push(["setItem", key, value])
  };
  const sdk = {
    environment: "crazygames",
    init: async () => calls.push(["init"]),
    data: storage,
    game: {
      settings: { muteAudio: true },
      addSettingsChangeListener: (listener) => { settingsListener = listener; },
      gameplayStart: () => calls.push(["start"]),
      gameplayStop: () => calls.push(["stop"]),
      happytime: () => calls.push(["happytime"]),
      updateRoom: (room) => calls.push(["updateRoom", room]),
      leftRoom: () => calls.push(["leftRoom"])
    }
  };
  installSdk(sdk);
  const muteChanges = [];
  const bridge = await initializeCrazyGames({ onMuteChange: (muted) => muteChanges.push(muted) });

  assert.equal(bridge.storage, storage);
  assert.deepEqual(muteChanges, [true]);
  settingsListener({ muteAudio: false });
  assert.deepEqual(muteChanges, [true, false]);

  bridge.gameplayStart();
  bridge.gameplayStop();
  bridge.happyTime();
  bridge.updateRoom({ roomId: "ABC123" });
  bridge.leftRoom();
  assert.deepEqual(calls, [
    ["init"],
    ["start"],
    ["stop"],
    ["happytime"],
    ["updateRoom", { roomId: "ABC123" }],
    ["leftRoom"]
  ]);
});

test("keeps the game playable when Progress Save is unavailable", async () => {
  const sdk = {
    environment: "local",
    init: async () => {},
    data: { getItem() { throw new Error("Progress Save is disabled"); } },
    game: { settings: { muteAudio: false } }
  };
  installSdk(sdk);
  const bridge = await initializeCrazyGames();
  assert.ok(bridge);
  assert.equal(bridge.storage, null);
});

test("returns null when SDK initialization fails", async () => {
  installSdk({ init: async () => { throw new Error("SDK unavailable"); } });
  assert.equal(await initializeCrazyGames(), null);
});
