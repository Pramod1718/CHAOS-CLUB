import { randomInt, randomUUID } from "node:crypto";
import { createRoomCode, normalizePlayerName } from "../src/game/lobby.js";

export function isPointNearSegment2D(start, end, point, radius) {
  if (![start?.x, start?.z, end?.x, end?.z, point?.x, point?.z, radius].every(Number.isFinite) || radius < 0) return false;
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const lengthSquared = dx * dx + dz * dz;
  const projection = lengthSquared > 0
    ? Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.z - start.z) * dz) / lengthSquared))
    : 0;
  const closestX = start.x + projection * dx;
  const closestZ = start.z + projection * dz;
  return Math.hypot(point.x - closestX, point.z - closestZ) < radius;
}

export function createRoomManager({ maxPlayers = 8, codeFactory = createRoomCode, countdownMs = 5000, matchDurationMs = 45000, freezeMoveDurationMs = null, freezeDurationMs = null } = {}) {
  const rooms = new Map();
  const clients = new Map();

  function snapshot(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      players: [...room.players.values()].map(({ id, name, ready, host }) => ({ id, name, ready, host }))
    };
  }
  function send(client, type, data = {}) {
    if (client?.connected && client.socket?.readyState === 1) client.socket.send(JSON.stringify({ type, ...data }));
  }
  function broadcast(room) {
    const state = snapshot(room);
    for (const id of room.players.keys()) send(clients.get(id), "ROOM_STATE", state);
  }
  function leave(client, closeHostRoom = true) {
    if (!client?.roomCode) return;
    const room = rooms.get(client.roomCode);
    client.roomCode = "";
    if (!room) return;
    if (room.hostId === client.id && closeHostRoom) {
      room.matchActive = false;
      clearRoomTimers(room);
      rooms.delete(room.code);
      for (const id of room.players.keys()) {
        const member = clients.get(id);
        if (member) member.roomCode = "";
        send(member, "ROOM_CLOSED");
      }
      return;
    }
    room.players.delete(client.id);
    if (!room.players.size) {
      room.matchActive = false;
      clearRoomTimers(room);
      rooms.delete(room.code);
      return;
    }
    if (room.matchActive && room.alivePlayers?.delete(client.id)) {
      if (room.alivePlayers.size <= 1) {
        if (room.matchMode === "fall") finishFallMatch(room);
        else if (room.matchMode === "dodge") finishDodgeMatch(room);
        else if (room.matchMode === "freeze") finishFreezeMatch(room);
      }
    }
    broadcast(room);
  }
  function clearRoomTimers(room) {
    if (room.matchTimer) clearTimeout(room.matchTimer);
    room.matchTimer = null;
    for (const timer of room.eventTimers ?? []) clearTimeout(timer);
    if (room.eventTimers) room.eventTimers.clear();
  }
  function scheduleTileWave(room, spawnAt) {
    const timer = setTimeout(() => {
      room.eventTimers?.delete(timer);
      if (rooms.get(room.code) !== room || !room.matchActive || room.matchMode !== "fall") return;
      const count = randomInt(4, 6);
      const tileIds = new Set();
      while (tileIds.size < count) tileIds.add(randomInt(0, 49));
      const event = {
        wave: ++room.tileWaveSequence,
        tileIds: [...tileIds],
        spawnAt,
        warningAt: spawnAt + 900
      };
      for (const id of room.players.keys()) send(clients.get(id), "TILE_WAVE", event);
      const nextAt = spawnAt + 2600;
      if (nextAt < room.startAt + matchDurationMs) scheduleTileWave(room, nextAt);
    }, Math.max(0, spawnAt - Date.now()));
    room.eventTimers ??= new Set();
    room.eventTimers.add(timer);
    timer.unref?.();
  }
  function scheduleHazard(room, spawnAt) {
    const delay = Math.max(0, spawnAt - Date.now());
    const timer = setTimeout(() => {
      room.eventTimers?.delete(timer);
      if (rooms.get(room.code) !== room || !room.matchActive || room.matchMode !== "dodge") return;
      const elapsed = Math.max(0, Date.now() - room.startAt - 950);
      const axis = randomInt(0, 2) === 0 ? "x" : "z";
      const laneIndex = randomInt(0, 7) - 3;
      const fromNegative = randomInt(0, 2) === 0;
      const speed = (fromNegative ? 1 : -1) * (4.2 + Math.min(2.6, elapsed / 18000));
      const event = { hazardId: ++room.hazardSequence, axis, laneIndex, fromNegative, speed, spawnAt };
      room.activeHazards ??= new Map();
      room.activeHazards.set(event.hazardId, event);
      for (const id of room.players.keys()) send(clients.get(id), "HAZARD_SPAWN", event);
      const nextAt = spawnAt + Math.max(620, 1180 - elapsed * 0.006);
      if (nextAt < room.startAt + matchDurationMs) scheduleHazard(room, nextAt);
    }, delay);
    room.eventTimers ??= new Set();
    room.eventTimers.add(timer);
    timer.unref?.();
  }
  function scheduleFreezePhase(room, signal, startAt, durationMs) {
    const timer = setTimeout(() => {
      room.eventTimers?.delete(timer);
      if (rooms.get(room.code) !== room || !room.matchActive || room.matchMode !== "freeze") return;
      room.freezeActive = signal === "FREEZE";
      room.freezePhase = (room.freezePhase ?? 0) + 1;
      if (room.freezeActive) {
        room.freezeBaselines = new Map();
        for (const id of room.alivePlayers) {
          const member = clients.get(id);
          if (member) room.freezeBaselines.set(id, { x: member.position.x, y: member.position.y, z: member.position.z });
        }
      }
      const event = { signal, phase: room.freezePhase, startAt, durationMs };
      for (const id of room.players.keys()) send(clients.get(id), "FREEZE_SIGNAL", event);
      const nextSignal = signal === "MOVE" ? "FREEZE" : "MOVE";
      const nextDuration = nextSignal === "FREEZE" ? (freezeDurationMs ?? randomInt(1300, 2201)) : (freezeMoveDurationMs ?? randomInt(2800, 5001));
      scheduleFreezePhase(room, nextSignal, startAt + durationMs, nextDuration);
    }, Math.max(0, startAt - Date.now()));
    room.eventTimers ??= new Set();
    room.eventTimers.add(timer);
    timer.unref?.();
  }
  function finishFreezeMatch(room) {
    if (!room.matchActive || room.matchMode !== "freeze") return;
    room.matchActive = false;
    clearRoomTimers(room);
    const winners = [...(room.alivePlayers ?? [])];
    const result = { mode: "freeze", winnerIds: winners, players: [...room.players.keys()].map((id) => ({ playerId: id, alive: room.alivePlayers.has(id) })) };
    for (const id of room.players.keys()) send(clients.get(id), "MATCH_RESULTS", result);
  }
  function eliminateFreezePlayer(room, client) {
    if (!room.alivePlayers?.has(client.id)) return;
    room.alivePlayers.delete(client.id);
    const elimination = { playerId: client.id, reason: "moved-during-freeze", aliveCount: room.alivePlayers.size };
    for (const id of room.players.keys()) send(clients.get(id), "PLAYER_ELIMINATED", elimination);
    if (room.alivePlayers.size <= 1) finishFreezeMatch(room);
  }
  function schedulePickup(room, spawnAt) {
    if (room.pickupsSpawned >= 12 || room.pickupsActive.size >= 5) return;
    const timer = setTimeout(() => {
      room.eventTimers?.delete(timer);
      if (rooms.get(room.code) !== room || !room.matchActive || room.matchMode !== "speed") return;
      let column = 3, row = 3;
      for (let attempt = 0; attempt < 24; attempt += 1) {
        column = randomInt(0, 7);
        row = randomInt(0, 7);
        const x = -5.76 + column * 1.92;
        const z = -5.76 + row * 1.92;
        if (![...room.pickupsActive.values()].every((pickup) => Math.hypot(pickup.x - x, pickup.z - z) > 1.2)) break;
      }
      const pickupId = ++room.pickupSequence;
      const x = -5.76 + column * 1.92;
      const z = -5.76 + row * 1.92;
      const pickup = { pickupId, column, row, x, z };
      room.pickupsActive.set(pickupId, pickup);
      room.pickupsSpawned += 1;
      for (const id of room.players.keys()) send(clients.get(id), "PICKUP_SPAWN", { pickupId, column, row, spawnAt });
    }, Math.max(0, spawnAt - Date.now()));
    room.eventTimers ??= new Set();
    room.eventTimers.add(timer);
    timer.unref?.();
  }
  function finishFallMatch(room) {
    if (!room.matchActive || room.matchMode !== "fall") return;
    room.matchActive = false;
    clearRoomTimers(room);
    const winners = [...(room.alivePlayers ?? [])];
    const result = {
      mode: "fall",
      winnerIds: winners,
      players: [...room.players.keys()].map((id) => ({ playerId: id, alive: room.alivePlayers.has(id) }))
    };
    for (const id of room.players.keys()) send(clients.get(id), "MATCH_RESULTS", result);
  }
  function finishDodgeMatch(room) {
    if (!room.matchActive || room.matchMode !== "dodge") return;
    room.matchActive = false;
    clearRoomTimers(room);
    const winners = [...(room.alivePlayers ?? [])];
    const result = {
      mode: "dodge",
      winnerIds: winners,
      players: [...room.players.keys()].map((id) => ({ playerId: id, alive: room.alivePlayers.has(id) }))
    };
    for (const id of room.players.keys()) send(clients.get(id), "MATCH_RESULTS", result);
  }
  function eliminateDodgePlayer(room, client) {
    if (!room.alivePlayers?.has(client.id)) return;
    room.alivePlayers.delete(client.id);
    const elimination = { playerId: client.id, reason: "hazard", aliveCount: room.alivePlayers.size };
    for (const id of room.players.keys()) send(clients.get(id), "PLAYER_ELIMINATED", elimination);
    if (room.alivePlayers.size <= 1) finishDodgeMatch(room);
  }
  function connect(socket) {
    const client = { id: randomUUID(), socket, connected: true, roomCode: "", lastMoveAt: 0, lastPickupRequestAt: 0, position: { x: 0, y: 0, z: 0, rotation: 0 } };
    clients.set(client.id, client);
    send(client, "WELCOME", { playerId: client.id });
    return {
      client,
      receive(raw) {
        if (!client.connected) return;
        let message;
        try { message = JSON.parse(String(raw)); } catch { return send(client, "ERROR", { message: "Invalid message." }); }
        if (!message || typeof message !== "object" || Array.isArray(message)) return;
        if (message.type === "CREATE") {
          leave(client);
          let code;
          for (let i = 0; i < 8; i += 1) {
            const candidate = codeFactory();
            if (!rooms.has(candidate)) { code = candidate; break; }
          }
          if (!code) return send(client, "ERROR", { message: "Could not create a room. Try again." });
          const player = { id: client.id, name: normalizePlayerName(message.name), ready: true, host: true };
          const room = { code, hostId: client.id, players: new Map([[client.id, player]]) };
          rooms.set(code, room); client.roomCode = code;
          return broadcast(room);
        }
        if (message.type === "JOIN") {
          leave(client);
          const code = String(message.code ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
          const room = rooms.get(code);
          if (!room) return send(client, "ERROR", { message: "Room not found. Check the code and try again." });
          if (room.matchActive) return send(client, "ERROR", { message: "That match is already in progress. Join after the round ends." });
          if (room.players.size >= maxPlayers) return send(client, "ERROR", { message: "That room is full. A room can hold up to eight players." });
          room.players.set(client.id, { id: client.id, name: normalizePlayerName(message.name), ready: false, host: false });
          client.roomCode = code;
          return broadcast(room);
        }
        const room = rooms.get(client.roomCode);
        if (!room || !room.players.has(client.id)) return send(client, "ERROR", { message: "Join a room first." });
        if (message.type === "READY") {
          if (room.matchActive) return send(client, "ERROR", { message: "Ready status cannot change during a match." });
          room.players.get(client.id).ready = Boolean(message.ready);
          return broadcast(room);
        }
        if (message.type === "START_MATCH") {
          if (room.hostId !== client.id) return send(client, "ERROR", { message: "Only the host can start the match." });
          if (room.matchActive) return send(client, "ERROR", { message: "A match is already in progress." });
          if ([...room.players.values()].some((player) => !player.ready)) return send(client, "ERROR", { message: "Everyone must be ready before starting." });
          const allowedModes = new Set(["fall", "dodge", "speed", "freeze", "memory", "loot"]);
          const mode = allowedModes.has(message.mode) ? message.mode : "fall";
          room.matchActive = true;
          clearRoomTimers(room);
          room.eventTimers = new Set();
          room.hazardSequence = 0;
          room.tileWaveSequence = 0;
          room.pickupSequence = 0;
          room.pickupsSpawned = 0;
          room.pickupsCollected = 0;
          room.pickupsActive = new Map();
          for (const memberId of room.players.keys()) {
            const member = clients.get(memberId);
            if (member) member.lastPickupRequestAt = 0;
          }
          room.alivePlayers = new Set(room.players.keys());
          room.activeHazards = new Map();
          room.freezeActive = false;
          room.freezePhase = 0;
          room.freezeBaselines = new Map();
          for (const memberId of room.players.keys()) {
            const member = clients.get(memberId);
            if (member) { member.position = { x: 0, y: 0, z: 0, rotation: 0 }; member.lastMoveAt = 0; }
          }
          room.matchSeed = randomInt(1, 0x7fffffff);
          room.matchMode = mode;
          room.startAt = Date.now() + countdownMs;
          if (mode === "fall") scheduleTileWave(room, room.startAt + 2600);
          if (mode === "dodge") scheduleHazard(room, room.startAt + 950);
          if (mode === "speed") for (let index = 0; index < 5; index += 1) schedulePickup(room, room.startAt + 150 + index * 100);
          if (mode === "freeze") scheduleFreezePhase(room, "MOVE", room.startAt, freezeMoveDurationMs ?? randomInt(2800, 5001));
          for (const id of room.players.keys()) send(clients.get(id), "MATCH_START", { mode, seed: room.matchSeed, startAt: room.startAt });
          if (room.matchTimer) clearTimeout(room.matchTimer);
          room.matchTimer = setTimeout(() => {
            if (rooms.get(room.code) !== room || !room.matchActive) return;
            if (room.matchMode === "fall") {
              finishFallMatch(room);
            } else if (room.matchMode === "dodge") {
              finishDodgeMatch(room);
            } else if (room.matchMode === "freeze") {
              finishFreezeMatch(room);
            } else {
              room.matchActive = false;
              clearRoomTimers(room);
              for (const id of room.players.keys()) send(clients.get(id), "MATCH_TIME_UP", { mode: room.matchMode });
            }
          }, Math.max(0, room.startAt + matchDurationMs - Date.now()));
          room.matchTimer.unref?.();
          return;
        }
        if (message.type === "COLLECT_PICKUP") {
          if (!room.matchActive || room.matchMode !== "speed" || !room.players.has(client.id)) return;
          const pickupId = Number(message.pickupId);
          if (!Number.isSafeInteger(pickupId) || pickupId < 1) return;
          const pickup = room.pickupsActive.get(pickupId);
          if (!pickup) return;
          const distance = Math.hypot(client.position.x - pickup.x, client.position.z - pickup.z);
          if (!Number.isFinite(distance) || distance > 1.35) return;
          const now = Date.now();
          if (now - client.lastPickupRequestAt < 80) return;
          client.lastPickupRequestAt = now;
          room.pickupsActive.delete(pickupId);
          room.pickupsCollected += 1;
          const result = { pickupId, collectorId: client.id, collected: room.pickupsCollected, x: pickup.x, z: pickup.z };
          for (const id of room.players.keys()) send(clients.get(id), "PICKUP_COLLECTED", result);
          if (room.pickupsCollected >= 12) {
            room.matchActive = false;
            clearRoomTimers(room);
            for (const id of room.players.keys()) send(clients.get(id), "MATCH_COMPLETED", { mode: "speed", winnerId: client.id, collected: room.pickupsCollected });
          } else if (room.pickupsSpawned < 12) {
            schedulePickup(room, Date.now() + 180);
          }
          return;
        }
        if (message.type === "PLAYER_FALLEN") {
          if (!room.matchActive || room.matchMode !== "fall" || !room.alivePlayers?.has(client.id)) return;
          // Only eliminate from the last server-accepted position. Never trust
          // coordinates supplied by the client in the fall notification.
          const { x, y, z } = client.position;
          if (![x, y, z].every(Number.isFinite) || y >= -2.3 || Math.abs(x) > 6.2 || Math.abs(z) > 6.2) return;
          room.alivePlayers.delete(client.id);
          const elimination = { playerId: client.id, reason: "fell", aliveCount: room.alivePlayers.size };
          for (const id of room.players.keys()) send(clients.get(id), "PLAYER_ELIMINATED", elimination);
          if (room.alivePlayers.size <= 1) finishFallMatch(room);
          return;
        }
        if (message.type === "MOVE") {
          if (!room.matchActive || ((room.matchMode === "fall" || room.matchMode === "dodge" || room.matchMode === "freeze") && !room.alivePlayers?.has(client.id))) return;
          const now = Date.now();
          if (now - (client.lastMoveAt || 0) < 45) return;
          const x = Number(message.x), y = Number(message.y), z = Number(message.z), rotation = Number(message.rotation);
          if (![x, y, z, rotation].every(Number.isFinite)) return;
          const previous = client.position;
          const elapsedSeconds = client.lastMoveAt ? Math.max(0.045, Math.min(0.25, (now - client.lastMoveAt) / 1000)) : 0.25;
          const horizontalDistance = Math.hypot(x - previous.x, z - previous.z);
          const verticalDistance = Math.abs(y - previous.y);
          const invalidBounds = Math.abs(x) > 6.2 || Math.abs(z) > 6.2 || y < -5 || y > 2.1;
          const impossibleMovement = horizontalDistance > 13.5 * elapsedSeconds + 0.65 || verticalDistance > 14 * elapsedSeconds + 0.7;
          if (invalidBounds || impossibleMovement) {
            send(client, "MOVE_CORRECT", { ...previous });
            return;
          }
          client.lastMoveAt = now;
          client.position = { x, y, z, rotation: Math.atan2(Math.sin(rotation), Math.cos(rotation)) };
          if (room.matchMode === "freeze" && room.freezeActive) {
            const baseline = room.freezeBaselines?.get(client.id);
            if (baseline && (Math.hypot(x - baseline.x, z - baseline.z) > 0.18 || Math.abs(y - baseline.y) > 0.18)) {
              eliminateFreezePlayer(room, client);
              return;
            }
          }
          if (room.matchMode === "dodge" && client.position.y <= 0.95) {
            const nowElapsed = Date.now();
            for (const [hazardId, hazard] of room.activeHazards ?? []) {
              const age = Math.max(0, (nowElapsed - hazard.spawnAt) / 1000);
              const start = hazard.fromNegative ? -7.65 : 7.65;
              const moving = start + hazard.speed * age;
              if (Math.abs(moving) > 8.65) {
                room.activeHazards.delete(hazardId);
                continue;
              }
              const hazardX = hazard.axis === "x" ? moving : hazard.laneIndex * 1.92;
              const hazardZ = hazard.axis === "z" ? moving : hazard.laneIndex * 1.92;
              if (isPointNearSegment2D(previous, client.position, { x: hazardX, z: hazardZ }, 1.16)) {
                eliminateDodgePlayer(room, client);
                return;
              }
            }
          }
          for (const id of room.players.keys()) {
            if (id !== client.id) send(clients.get(id), "PLAYER_MOVE", {
              playerId: client.id,
              x: client.position.x,
              y: client.position.y,
              z: client.position.z,
              rotation: client.position.rotation
            });
          }
          return;
        }
        if (message.type === "LEAVE") leave(client);
      },
      disconnect() {
        if (!client.connected) return;
        client.connected = false;
        leave(client);
        clients.delete(client.id);
      }
    };
  }
  return { connect, get roomCount() { return rooms.size; }, get playerCount() { return clients.size; } };
}
