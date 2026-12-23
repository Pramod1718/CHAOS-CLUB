import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { createRoomManager } from "./rooms.js";

const port = Number(process.env.PORT || 3001);
const httpServer = createServer((request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
    response.end(JSON.stringify({ ok: true, service: "chaos-club-lobby" }));
    return;
  }
  response.writeHead(404);
  response.end("Not found");
});
const wss = new WebSocketServer({ server: httpServer, maxPayload: 8 * 1024 });
const rooms = createRoomManager();

wss.on("connection", (socket) => {
  const session = rooms.connect(socket);
  socket.on("message", (data) => session.receive(data));
  socket.on("close", () => session.disconnect());
  socket.on("error", () => session.disconnect());
});

const heartbeat = setInterval(() => {
  for (const socket of wss.clients) {
    if (socket.readyState === 1) socket.ping();
  }
}, 25000);
httpServer.listen(port, "0.0.0.0", () => {
  console.log(`CHAOS CLUB lobby server listening on port ${port}`);
});
function shutdown() {
  clearInterval(heartbeat);
  for (const socket of wss.clients) socket.close(1001, "Server shutting down");
  httpServer.close(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
