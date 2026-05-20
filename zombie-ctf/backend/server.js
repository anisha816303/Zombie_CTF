require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const puzzleRoutes = require('./routes/puzzles');

const http = require('http');
const { Server } = require('socket.io');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

app.use(cors());
app.use(express.json());

// Make io accessible to routes
app.set('io', io);

io.on('connection', (socket) => {
  socket.on('join-room', (roomCode) => {
    socket.join(roomCode);
    socket.on('sector-b-action', (data) => {
      // data: { roomCode, userId, station, color, isHolding }
      io.to(data.roomCode).emit('sector-b-update', data);
    });
    
    socket.on('control-room-action', (data) => {
      // data: { roomCode, freq, amp, phase, harm }
      socket.to(data.roomCode).emit('control-room-update', data);
    });

    socket.on('server-core-action', (data) => {
      socket.to(data.roomCode).emit('server-core-update', data);
    });

    socket.on('ventilation-action', (data) => {
      socket.to(data.roomCode).emit('ventilation-update', data);
    });

    socket.on('biowaste-action', (data) => {
      socket.to(data.roomCode).emit('biowaste-update', data);
    });
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/puzzles', puzzleRoutes);

// Database Connection
mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/zombie-ctf')
.then(() => console.log('MongoDB Connected'))
.catch(err => console.error(err));

const PORT = process.env.PORT || 5000;
server.listen(PORT, () => console.log(`Server running on port ${PORT}`));
