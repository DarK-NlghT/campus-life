import { io } from 'socket.io-client';

let socket = null;

export function connectSocket() {
  const token = sessionStorage.getItem('token');
  if (!token) return null;
  if (socket) {
    socket.auth = { token };
    if (!socket.connected) socket.connect();
    return socket;
  }
  socket = io('/', {
    auth: { token },
    transports: ['websocket', 'polling']
  });
  return socket;
}

export function getSocket() {
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
