import { randomInt, randomUUID } from "node:crypto";
import { createRoomCode, normalizePlayerName } from "../src/game/lobby.js";

export function createRoomManager({ maxPlayers = 8, codeFactory = createRoomCode } = {}) {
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
    if (client?.socket?.readyState === 1) client.socket.send(JSON.stringify({ type, ...data }));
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
      rooms.delete(room.code);
      for (const id of room.players.keys()) {
        const member = clients.get(id);
        if (member) member.roomCode = "";
        send(member, "ROOM_CLOSED");
      }
      return;
    }
    room.players.delete(client.id);
    if (!room.players.size) rooms.delete(room.code);
    else broadcast(room);
  }
  function connect(socket) {
    const client = { id: randomUUID(), socket, roomCode: "", lastMessageAt: 0 };
    clients.set(client.id, client);
    send(client, "WELCOME", { playerId: client.id });
    return {
      client,
      receive(raw) {
        if (Date.now() - client.lastMessageAt < 80) return send(client, "ERROR", { message: "Please slow down." });
        client.lastMessageAt = Date.now();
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
          if (room.players.size >= maxPlayers) return send(client, "ERROR", { message: "That room is full. A room can hold up to eight players." });
          room.players.set(client.id, { id: client.id, name: normalizePlayerName(message.name), ready: false, host: false });
          client.roomCode = code;
          return broadcast(room);
        }
        const room = rooms.get(client.roomCode);
        if (!room || !room.players.has(client.id)) return send(client, "ERROR", { message: "Join a room first." });
        if (message.type === "READY") {
          room.players.get(client.id).ready = Boolean(message.ready);
          return broadcast(room);
        }
        if (message.type === "LEAVE") leave(client);
      },
      disconnect() {
        leave(client);
        clients.delete(client.id);
      }
    };
  }
  return { connect, get roomCount() { return rooms.size; }, get playerCount() { return clients.size; } };
}
