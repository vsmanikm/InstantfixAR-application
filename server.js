
const path = require('path');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;

// Serve static files
app.use(express.static(path.join(__dirname, 'public'), { index: false }));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard.html'));
});


// Simple health endpoint
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// Room state tracking (in-memory)
const roomState = new Map();

io.on('connection', (socket) => {
  let joinedRoom = null;
  let role = null;

  socket.on('join', ({ room, userRole }) => {
    joinedRoom = room;
    role = userRole;
    socket.join(room);

    const clients = io.sockets.adapter.rooms.get(room) || new Set();
    io.to(room).emit('room-info', { count: clients.size });

    if (!roomState.has(room)) roomState.set(room, { participants: [] });
    const rs = roomState.get(room);
    rs.participants.push({ id: socket.id, role });

    // Notify when 2 peers are present
    if (clients.size >= 2) {
      io.to(room).emit('ready');
    }
  });

  // WebRTC signaling relay
  socket.on('offer', ({ room, sdp }) => {
    socket.to(room).emit('offer', { sdp });
  });

  socket.on('answer', ({ room, sdp }) => {
    socket.to(room).emit('answer', { sdp });
  });

  socket.on('candidate', ({ room, candidate }) => {
    socket.to(room).emit('candidate', { candidate });
  });

  // Annotation events (Technician -> user)
  socket.on('draw', ({ room, stroke }) => {
    socket.to(room).emit('draw', { stroke });
  });

  socket.on('clear', ({ room }) => {
    socket.to(room).emit('clear');
  });

  socket.on('undo', ({ room }) => {
    socket.to(room).emit('undo');
  });

  // Text messages from Technician to user (relayed to room)
  socket.on('message', ({ room, text }) => {
    const rs = roomState.get(room);
    const sender = rs ? rs.participants.find(p => p.id === socket.id) : null;
    const role = sender ? sender.role : 'unknown';
    io.to(room).emit('message', { text, role });
  });

  // Clear messages in room
  socket.on('clear-messages', ({ room }) => {
    io.to(room).emit('clear-messages');
  });

  // Technician requests user camera; relay only to other participants
  socket.on('request-camera', ({ room }) => {
    socket.to(room).emit('request-camera');
  });

  socket.on('camera-shared', ({ room }) => {
    socket.to(room).emit('camera-shared', { from: socket.id });
  });

  socket.on('disconnect', () => {
    if (joinedRoom) {
      const rs = roomState.get(joinedRoom);
      if (rs) {
        rs.participants = rs.participants.filter(p => p.id !== socket.id);
        if (rs.participants.length === 0) {
          roomState.delete(joinedRoom);
        }
      }
      socket.to(joinedRoom).emit('peer-disconnected');
    }
  });
});

server.listen(PORT, () => {
  console.log(`InstantFixAR server running on http://localhost:${PORT}`);
});
