import { io, Socket } from 'socket.io-client';

// Connect to same origin so Vite proxy (dev) and Express static server (prod)
// both work seamlessly from localhost and LAN phones on Wi-Fi.
export const socket: Socket = io({
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 500,
  reconnectionDelayMax: 3000,
  transports: ['polling', 'websocket'],
  tryAllTransports: true,
});
