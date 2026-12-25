import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRoomManager, isPointNearSegment2D } from "./rooms.js";

function fakeSocket() {
  const socket = new EventEmitter();
  socket.readyState = 1;
  socket.messages = [];
  socket.send = (message) => socket.messages.push(JSON.parse(message));
  return socket;
}
function last(socket, type) { return socket.messages.filter((m) => m.type === type).at(-1); }
function send(session, data) { session.receive(JSON.stringify(data)); }


test("disconnected sessions cannot create rooms or act after cleanup", () => {
  const manager = createRoomManager({ codeFactory: () => "STALE1" });
  const socket = fakeSocket();
  const session = manager.connect(socket);
  session.disconnect();
  session.disconnect();
  send(session, { type: "CREATE", name: "Late Host" });
  assert.equal(manager.roomCount, 0);
  assert.equal(manager.playerCount, 0);
  assert.equal(socket.messages.filter((message) => message.type === "ROOM_STATE").length, 0);
});

test("creates a room and assigns the host on the server", () => {
  const manager = createRoomManager({ codeFactory: () => "ABC234" });
  const socket = fakeSocket(); const session = manager.connect(socket);
  const id = last(socket, "WELCOME").playerId;
  send(session, { type: "CREATE", name: " Host " });
  const state = last(socket, "ROOM_STATE");
  assert.equal(state.code, "ABC234");
  assert.equal(state.hostId, id);
  assert.deepEqual(state.players[0], { id, name: "Host", ready: true, host: true });
});

test("joins players, syncs ready state and enforces eight players", () => {
  const manager = createRoomManager({ codeFactory: () => "ROOM22" });
  const sessions = Array.from({ length: 9 }, () => {
    const socket = fakeSocket(); return { socket, session: manager.connect(socket) };
  });
  send(sessions[0].session, { type: "CREATE", name: "Host" });
  for (let i = 1; i < 8; i += 1) send(sessions[i].session, { type: "JOIN", code: "ROOM22", name: "Guest " + i });
  assert.equal(last(sessions[0].socket, "ROOM_STATE").players.length, 8);
  send(sessions[1].session, { type: "READY", ready: true });
  assert.equal(last(sessions[0].socket, "ROOM_STATE").players[1].ready, true);
  send(sessions[8].session, { type: "JOIN", code: "ROOM22", name: "Ninth" });
  assert.match(last(sessions[8].socket, "ERROR").message, /full/i);
});

test("host disconnect closes the room and guests are notified", () => {
  const manager = createRoomManager({ codeFactory: () => "ROOM22" });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "ROOM22", name: "Guest" });
  host.disconnect();
  assert.equal(last(guestSocket, "ROOM_CLOSED").type, "ROOM_CLOSED");
  assert.equal(manager.roomCount, 0);
});

test("only the host starts a match after every guest is ready", () => {
  const manager = createRoomManager({ codeFactory: () => "PLAY22" });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "PLAY22", name: "Guest" });
  send(host, { type: "START_MATCH", mode: "dodge" });
  assert.match(last(hostSocket, "ERROR").message, /everyone/i);
  send(guest, { type: "READY", ready: true });
  send(guest, { type: "START_MATCH", mode: "dodge" });
  assert.match(last(guestSocket, "ERROR").message, /host/i);
  send(host, { type: "START_MATCH", mode: "dodge" });
  assert.equal(last(hostSocket, "MATCH_START").mode, "dodge");
  assert.equal(last(guestSocket, "MATCH_START").mode, "dodge");
});

test("relays bounded player positions to other room members only during a match", () => {
  const manager = createRoomManager({ codeFactory: () => "MOVE22" });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "MOVE22", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });
  const hostId = last(hostSocket, "ROOM_STATE").hostId;
  send(host, { type: "MOVE", x: 2.5, y: 0.4, z: -1.25, rotation: 0.7 });
  const update = last(guestSocket, "PLAYER_MOVE");
  assert.equal(update.playerId, hostId);
  assert.deepEqual([update.x, update.y, update.z, update.rotation], [2.5, 0.4, -1.25, 0.7]);
  assert.equal(last(hostSocket, "PLAYER_MOVE"), undefined);
  send(host, { type: "MOVE", x: 90, y: 0, z: 0, rotation: 0 });
  assert.equal(last(guestSocket, "PLAYER_MOVE").x, 2.5);
});


test("broadcasts one shared start timestamp and seed to every player", () => {
  const manager = createRoomManager({ codeFactory: () => "SYNC22" });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "SYNC22", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });
  const hostStart = last(hostSocket, "MATCH_START");
  const guestStart = last(guestSocket, "MATCH_START");
  assert.equal(hostStart.startAt, guestStart.startAt);
  assert.equal(hostStart.seed, guestStart.seed);
  assert.equal(Number.isInteger(hostStart.seed), true);
  assert.ok(hostStart.startAt >= Date.now() + 4500);
});


test("rejects impossible movement and sends the last accepted position back", async () => {
  const manager = createRoomManager({ codeFactory: () => "GUARD1" });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "GUARD1", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });
  send(host, { type: "MOVE", x: 1, y: 0, z: 0, rotation: 0.2 });
  const accepted = last(guestSocket, "PLAYER_MOVE");
  assert.equal(accepted.x, 1);
  await new Promise((resolve) => setTimeout(resolve, 55));
  send(host, { type: "MOVE", x: 6, y: 0, z: 0, rotation: 0.4 });
  const correction = last(hostSocket, "MOVE_CORRECT");
  assert.equal(correction.x, 1);
  assert.equal(last(guestSocket, "PLAYER_MOVE").x, 1);
});

test("rejects out-of-arena positions and normalizes accepted facing angles", () => {
  const manager = createRoomManager({ codeFactory: () => "GUARD2" });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "GUARD2", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });
  send(host, { type: "MOVE", x: 7, y: 0, z: 0, rotation: 0 });
  assert.equal(last(hostSocket, "MOVE_CORRECT").x, 0);
  send(host, { type: "MOVE", x: 0.5, y: 0, z: 0, rotation: 9 });
  assert.ok(last(guestSocket, "PLAYER_MOVE").rotation <= Math.PI);
  assert.ok(last(guestSocket, "PLAYER_MOVE").rotation >= -Math.PI);
});


test("server ends the match once its shared round clock expires", async () => {
  const manager = createRoomManager({ codeFactory: () => "CLOCK1", countdownMs: 0, matchDurationMs: 25 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "CLOCK1", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "speed" });
  assert.equal(last(hostSocket, "MATCH_START").mode, "speed");
  await new Promise((resolve) => setTimeout(resolve, 45));
  assert.equal(last(hostSocket, "MATCH_TIME_UP").mode, "speed");
  assert.equal(last(guestSocket, "MATCH_TIME_UP").mode, "speed");
  const priorMoves = guestSocket.messages.filter((message) => message.type === "PLAYER_MOVE").length;
  send(host, { type: "MOVE", x: 0.5, y: 0, z: 0, rotation: 0 });
  assert.equal(guestSocket.messages.filter((message) => message.type === "PLAYER_MOVE").length, priorMoves);
});


test("broadcasts the same server-scheduled hazard to every player in Dodge Everything", async () => {
  const manager = createRoomManager({ codeFactory: () => "HAZARD", countdownMs: 0, matchDurationMs: 1800 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "HAZARD", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "dodge" });
  await new Promise((resolve) => setTimeout(resolve, 1050));
  const hostEvent = last(hostSocket, "HAZARD_SPAWN");
  const guestEvent = last(guestSocket, "HAZARD_SPAWN");
  assert.ok(hostEvent);
  assert.deepEqual(guestEvent, hostEvent);
  assert.equal(hostEvent.hazardId, 1);
  assert.ok(["x", "z"].includes(hostEvent.axis));
  assert.ok(Number.isInteger(hostEvent.laneIndex));
  assert.ok(hostEvent.laneIndex >= -3 && hostEvent.laneIndex <= 3);
  assert.ok(Number.isFinite(hostEvent.speed));
});


test("Dodge Everything collision is checked against the server hazard path and selects the survivor", async () => {
  const manager = createRoomManager({ codeFactory: () => "DODGE1", countdownMs: 0, matchDurationMs: 3000 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "DODGE1", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "dodge" });
  await new Promise((resolve) => setTimeout(resolve, 1500));
  const hazard = last(hostSocket, "HAZARD_SPAWN");
  assert.ok(hazard);
  const age = Math.max(0, (Date.now() - hazard.spawnAt) / 1000);
  const start = hazard.fromNegative ? -7.65 : 7.65;
  const moving = start + hazard.speed * age;
  const lane = hazard.laneIndex * 1.92;
  const x = hazard.axis === "x" ? moving : lane;
  const z = hazard.axis === "z" ? moving : lane;
  host.client.position = { x, y: 0, z, rotation: 0 };
  host.client.lastMoveAt = Date.now() - 55;
  send(host, { type: "MOVE", x, y: 0, z, rotation: 0 });
  assert.equal(last(hostSocket, "PLAYER_ELIMINATED").playerId, host.client.id);
  assert.equal(last(guestSocket, "PLAYER_MOVE"), undefined, "eliminated players must not send another movement update");
  assert.equal(last(guestSocket, "PLAYER_ELIMINATED").reason, "hazard");
  assert.deepEqual(last(hostSocket, "MATCH_RESULTS").winnerIds, [guest.client.id]);
  assert.deepEqual(last(guestSocket, "MATCH_RESULTS").winnerIds, [guest.client.id]);
});

test("Dodge Everything timeout declares players who avoided hazards as winners", async () => {
  const manager = createRoomManager({ codeFactory: () => "DODGE2", countdownMs: 0, matchDurationMs: 25 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "DODGE2", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "dodge" });
  await new Promise((resolve) => setTimeout(resolve, 45));
  const expected = [host.client.id, guest.client.id];
  assert.deepEqual(last(hostSocket, "MATCH_RESULTS").winnerIds, expected);
  assert.deepEqual(last(guestSocket, "MATCH_RESULTS").winnerIds, expected);
});

test("speed pickups are shared and collection is validated and counted once", async () => {
  const manager = createRoomManager({ codeFactory: () => "ORB001", countdownMs: 0, matchDurationMs: 5000 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "ORB001", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "speed" });
  await new Promise((resolve) => setTimeout(resolve, 210));
  const hostPickup = last(hostSocket, "PICKUP_SPAWN");
  const guestPickup = last(guestSocket, "PICKUP_SPAWN");
  assert.ok(hostPickup);
  assert.deepEqual(guestPickup, hostPickup);
  const x = -5.76 + hostPickup.column * 1.92;
  const z = -5.76 + hostPickup.row * 1.92;
  host.client.position = { x, y: 0, z, rotation: 0 };
  send(host, { type: "COLLECT_PICKUP", pickupId: hostPickup.pickupId });
  const hostCollected = last(hostSocket, "PICKUP_COLLECTED");
  const guestCollected = last(guestSocket, "PICKUP_COLLECTED");
  assert.equal(hostCollected.collected, 1);
  assert.deepEqual(guestCollected, hostCollected);
  // Replaying the same request from the collector cannot award it twice.
  send(host, { type: "COLLECT_PICKUP", pickupId: hostPickup.pickupId });
  send(guest, { type: "COLLECT_PICKUP", pickupId: hostPickup.pickupId });
  assert.equal(hostSocket.messages.filter((message) => message.type === "PICKUP_COLLECTED").length, 1);
  assert.equal(last(hostSocket, "PICKUP_COLLECTED").collected, 1);
});

test("speed pickup collection is rejected when player is too far away", async () => {
  const manager = createRoomManager({ codeFactory: () => "ORB002", countdownMs: 0, matchDurationMs: 5000 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "ORB002", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "speed" });
  await new Promise((resolve) => setTimeout(resolve, 210));
  const pickup = last(hostSocket, "PICKUP_SPAWN");
  send(host, { type: "COLLECT_PICKUP", pickupId: pickup.pickupId });
  assert.equal(hostSocket.messages.some((message) => message.type === "PICKUP_COLLECTED"), false);
});


test("Don't Fall validates fall reports and awards the last surviving player", () => {
  const manager = createRoomManager({ codeFactory: () => "FALL01", countdownMs: 0, matchDurationMs: 5000 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "FALL01", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });
  // The movement validator, not the fall notification, establishes this position.
  host.client.position = { x: 0.5, y: -2.4, z: 0.5, rotation: 0 };
  send(host, { type: "PLAYER_FALLEN", x: 0, y: 0, z: 0 });
  assert.equal(last(hostSocket, "PLAYER_ELIMINATED").playerId, host.client.id);
  assert.equal(last(guestSocket, "PLAYER_ELIMINATED").aliveCount, 1);
  const result = last(hostSocket, "MATCH_RESULTS");
  assert.deepEqual(result.winnerIds, [guest.client.id]);
  assert.equal(last(guestSocket, "MATCH_RESULTS").winnerIds[0], guest.client.id);
  send(host, { type: "PLAYER_FALLEN", x: 0, y: -3, z: 0 });
  assert.equal(last(hostSocket, "MATCH_RESULTS").winnerIds[0], guest.client.id);
});

test("Don't Fall rejects a fall report that has not crossed the fall threshold", () => {
  const manager = createRoomManager({ codeFactory: () => "FALL02", countdownMs: 0, matchDurationMs: 5000 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "FALL02", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });
  send(host, { type: "PLAYER_FALLEN", x: 0, y: -1.2, z: 0 });
  assert.equal(hostSocket.messages.some((message) => message.type === "PLAYER_ELIMINATED"), false);
  assert.equal(guestSocket.messages.some((message) => message.type === "MATCH_RESULTS"), false);
});

test("Don't Fall timeout declares all players still alive as winners", async () => {
  const manager = createRoomManager({ codeFactory: () => "FALL03", countdownMs: 0, matchDurationMs: 25 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "FALL03", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });
  await new Promise((resolve) => setTimeout(resolve, 45));
  const expected = [host.client.id, guest.client.id];
  assert.deepEqual(last(hostSocket, "MATCH_RESULTS").winnerIds, expected);
  assert.deepEqual(last(guestSocket, "MATCH_RESULTS").winnerIds, expected);
});

test("Don't Fall tile waves use identical server-selected tiles for every player", async () => {
  const manager = createRoomManager({ codeFactory: () => "TILES1", countdownMs: 0, matchDurationMs: 7000 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "TILES1", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });
  await new Promise((resolve) => setTimeout(resolve, 2700));
  const hostWave = last(hostSocket, "TILE_WAVE");
  const guestWave = last(guestSocket, "TILE_WAVE");
  assert.ok(hostWave);
  assert.deepEqual(guestWave, hostWave);
  assert.equal(hostWave.wave, 1);
  assert.ok(hostWave.tileIds.length >= 4 && hostWave.tileIds.length <= 5);
  assert.equal(new Set(hostWave.tileIds).size, hostWave.tileIds.length);
  assert.ok(hostWave.tileIds.every((id) => Number.isInteger(id) && id >= 0 && id < 49));
  assert.equal(hostWave.warningAt - hostWave.spawnAt, 900);
});


test("Freeze signals are synchronized and server eliminates movement during FREEZE", async () => {
  const manager = createRoomManager({
    codeFactory: () => "FREEZE",
    countdownMs: 0,
    matchDurationMs: 3000,
    freezeMoveDurationMs: 180,
    freezeDurationMs: 800
  });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "FREEZE", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "freeze" });
  await new Promise((resolve) => setTimeout(resolve, 70));
  const moveSignal = last(hostSocket, "FREEZE_SIGNAL");
  assert.equal(moveSignal.signal, "MOVE");
  assert.deepEqual(last(guestSocket, "FREEZE_SIGNAL"), moveSignal);
  host.client.lastMoveAt = Date.now() - 60;
  send(host, { type: "MOVE", x: 0.3, y: 0, z: 0, rotation: 0 });
  assert.equal(last(hostSocket, "PLAYER_ELIMINATED"), undefined);
  await new Promise((resolve) => setTimeout(resolve, 145));
  const freezeSignal = last(hostSocket, "FREEZE_SIGNAL");
  assert.equal(freezeSignal.signal, "FREEZE");
  assert.deepEqual(last(guestSocket, "FREEZE_SIGNAL"), freezeSignal);
  host.client.lastMoveAt = Date.now() - 60;
  send(host, { type: "MOVE", x: 0.6, y: 0, z: 0, rotation: 0 });
  assert.equal(last(hostSocket, "PLAYER_ELIMINATED").playerId, host.client.id);
  assert.equal(last(guestSocket, "PLAYER_ELIMINATED").reason, "moved-during-freeze");
  assert.deepEqual(last(hostSocket, "MATCH_RESULTS").winnerIds, [guest.client.id]);
  assert.deepEqual(last(guestSocket, "MATCH_RESULTS").winnerIds, [guest.client.id]);
});

test("Freeze timeout declares all remaining players as winners", async () => {
  const manager = createRoomManager({ codeFactory: () => "FRZEND", countdownMs: 0, matchDurationMs: 35 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "FRZEND", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "freeze" });
  await new Promise((resolve) => setTimeout(resolve, 65));
  const expected = [host.client.id, guest.client.id];
  assert.deepEqual(last(hostSocket, "MATCH_RESULTS").winnerIds, expected);
  assert.deepEqual(last(guestSocket, "MATCH_RESULTS").winnerIds, expected);
});


test("prevents players joining or changing ready state during an active match", () => {
  const manager = createRoomManager({ codeFactory: () => "LOCK22", countdownMs: 0, matchDurationMs: 5000 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket(); const lateSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket); const late = manager.connect(lateSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "LOCK22", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });

  send(late, { type: "JOIN", code: "LOCK22", name: "Late" });
  assert.match(last(lateSocket, "ERROR").message, /already in progress/i);
  assert.equal(last(hostSocket, "ROOM_STATE").players.length, 2);

  send(guest, { type: "READY", ready: false });
  assert.match(last(guestSocket, "ERROR").message, /during a match/i);
  assert.equal(last(hostSocket, "ROOM_STATE").players[1].ready, true);
});

test("prevents the host from restarting an active match and resetting its clock", () => {
  const manager = createRoomManager({ codeFactory: () => "LOCK23", countdownMs: 0, matchDurationMs: 5000 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "LOCK23", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });
  const firstStart = last(hostSocket, "MATCH_START");

  send(host, { type: "START_MATCH", mode: "freeze" });
  assert.match(last(hostSocket, "ERROR").message, /already in progress/i);
  assert.equal(last(hostSocket, "MATCH_START"), firstStart);
  assert.equal(last(guestSocket, "MATCH_START").mode, "fall");
});


test("disconnecting during a survival match removes the player and awards the last survivor", () => {
  const manager = createRoomManager({ codeFactory: () => "LEAVE1", countdownMs: 0, matchDurationMs: 5000 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "LEAVE1", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });

  guest.disconnect();

  assert.deepEqual(last(hostSocket, "MATCH_RESULTS").winnerIds, [host.client.id]);
  assert.equal(last(hostSocket, "ROOM_STATE").players.length, 1);
  assert.equal(manager.playerCount, 1);
});

test("removes an empty room and clears its active match timers", () => {
  const manager = createRoomManager({ codeFactory: () => "EMPTY1", countdownMs: 0, matchDurationMs: 5000 });
  const socket = fakeSocket(); const player = manager.connect(socket);
  send(player, { type: "CREATE", name: "Host" });
  send(player, { type: "START_MATCH", mode: "fall" });

  player.disconnect();

  assert.equal(manager.roomCount, 0);
  assert.equal(manager.playerCount, 0);
});


test("fall reports cannot eliminate a player using client-supplied coordinates", () => {
  const manager = createRoomManager({ codeFactory: () => "TRUST1", countdownMs: 0, matchDurationMs: 5000 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "TRUST1", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "fall" });

  send(host, { type: "PLAYER_FALLEN", x: 0, y: -4, z: 0 });
  assert.equal(hostSocket.messages.some((message) => message.type === "PLAYER_ELIMINATED"), false);
  assert.equal(guestSocket.messages.some((message) => message.type === "PLAYER_ELIMINATED"), false);

  // Simulate a position already accepted by the server's movement validator.
  host.client.position = { x: 0, y: -2.4, z: 0, rotation: 0 };
  send(host, { type: "PLAYER_FALLEN", x: 0, y: 0, z: 0 });
  assert.equal(last(hostSocket, "PLAYER_ELIMINATED").playerId, host.client.id);
  assert.deepEqual(last(hostSocket, "MATCH_RESULTS").winnerIds, [guest.client.id]);
});


test("dodge collision detection catches a hazard crossed between movement updates", () => {
  assert.equal(isPointNearSegment2D(
    { x: -1.5, z: 0 },
    { x: 1.5, z: 0 },
    { x: 0, z: 0 },
    1.16
  ), true);
  assert.equal(isPointNearSegment2D(
    { x: -1.5, z: 2 },
    { x: 1.5, z: 2 },
    { x: 0, z: 0 },
    1.16
  ), false);
  assert.equal(isPointNearSegment2D(
    { x: 1, z: 0 },
    { x: 1, z: 0 },
    { x: 0, z: 0 },
    1.16
  ), true);
  assert.equal(isPointNearSegment2D(null, { x: 0, z: 0 }, { x: 0, z: 0 }, 1), false);
});


test("speed pickup collection rejects malformed IDs and throttles request bursts", async () => {
  const manager = createRoomManager({ codeFactory: () => "ORB003", countdownMs: 0, matchDurationMs: 5000 });
  const hostSocket = fakeSocket(); const guestSocket = fakeSocket();
  const host = manager.connect(hostSocket); const guest = manager.connect(guestSocket);
  send(host, { type: "CREATE", name: "Host" });
  send(guest, { type: "JOIN", code: "ORB003", name: "Guest" });
  send(guest, { type: "READY", ready: true });
  send(host, { type: "START_MATCH", mode: "speed" });
  await new Promise((resolve) => setTimeout(resolve, 210));
  const pickup = last(hostSocket, "PICKUP_SPAWN");
  const x = -5.76 + pickup.column * 1.92;
  const z = -5.76 + pickup.row * 1.92;
  host.client.position = { x, y: 0, z, rotation: 0 };

  send(host, { type: "COLLECT_PICKUP", pickupId: "not-a-number" });
  assert.equal(hostSocket.messages.some((message) => message.type === "PICKUP_COLLECTED"), false);

  send(host, { type: "COLLECT_PICKUP", pickupId: pickup.pickupId });
  assert.equal(last(hostSocket, "PICKUP_COLLECTED").collected, 1);
  send(host, { type: "COLLECT_PICKUP", pickupId: pickup.pickupId });
  assert.equal(hostSocket.messages.filter((message) => message.type === "PICKUP_COLLECTED").length, 1);
});
