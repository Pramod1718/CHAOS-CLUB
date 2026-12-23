import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRoomManager } from "./rooms.js";

function fakeSocket() {
  const socket = new EventEmitter();
  socket.readyState = 1;
  socket.messages = [];
  socket.send = (message) => socket.messages.push(JSON.parse(message));
  return socket;
}
function last(socket, type) { return socket.messages.filter((m) => m.type === type).at(-1); }
function send(session, data) { session.receive(JSON.stringify(data)); }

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
