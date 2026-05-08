const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const rateLimit = require('express-rate-limit');
const roomManager = require('./lib/roomManager');

const app = express();

// Request logger for debugging
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.url}`);
    next();
});

// Trust the proxy (Apache/Nginx) to get correct client IPs for rate limiting
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server, {
    maxHttpBufferSize: 1e7, // 10MB limit
    cors: {
        origin: "*",
        methods: ["GET", "POST"]
    }
});


const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

app.use(express.static(path.join(__dirname, 'public')));
app.use('/share', express.static(path.join(__dirname, 'public')));

// Socket.io Logic
io.on('connection', (socket) => {
    console.log(`User connected: ${socket.id}`);

    socket.on('create-room', (data) => {
        const password = data?.password || null;
        const room = roomManager.createRoom(password);
        const joinResult = roomManager.joinRoom(room.id, socket.id, password);
        socket.join(room.id);
        socket.emit('room-created', { roomId: room.id, role: 'sender' });
    });

    socket.on('join-room', (data) => {
        const { roomId, password } = data;
        const result = roomManager.joinRoom(roomId, socket.id, password);
        
        if (result.error) {
            return socket.emit('error-msg', result.error);
        }

        socket.join(roomId);
        socket.emit('joined-room', { roomId, role: result.role });

        // Notify the other party
        if (result.role === 'receiver') {
            socket.to(roomId).emit('receiver-joined');
        }
    });

    // --- ORIGINAL FILE TRANSFER (Isolated) ---
    socket.on('start-transfer', (metadata) => {
        const roomId = [...socket.rooms].find(r => r !== socket.id);
        const room = roomManager.getRoom(roomId);
        if (room && room.receiver) {
            io.to(room.receiver).emit('incoming-transfer', metadata);
        }
    });

    socket.on('file-chunk', (chunk) => {
        const roomId = [...socket.rooms].find(r => r !== socket.id);
        const room = roomManager.getRoom(roomId);
        if (room && room.receiver) {
            io.to(room.receiver).emit('chunk-relay', chunk);
        }
    });

    socket.on('chunk-received', (data) => {
        const roomId = [...socket.rooms].find(r => r !== socket.id);
        const room = roomManager.getRoom(roomId);
        if (room && room.sender) {
            io.to(room.sender).emit('next-chunk', data);
        }
    });

    socket.on('transfer-complete', () => {
        const roomId = [...socket.rooms].find(r => r !== socket.id);
        const room = roomManager.getRoom(roomId);
        if (room && room.receiver) {
            io.to(room.receiver).emit('transfer-finished');
        }
    });

    // --- CHAT ATTACHMENTS (Bi-directional) ---
    socket.on('chat-file-metadata', (metadata) => {
        const roomId = [...socket.rooms].find(r => r !== socket.id);
        socket.to(roomId).emit('chat-incoming-file', metadata);
    });

    socket.on('chat-file-chunk', (chunk) => {
        const roomId = [...socket.rooms].find(r => r !== socket.id);
        socket.to(roomId).emit('chat-chunk-relay', chunk);
    });

    socket.on('chat-chunk-received', (data) => {
        const roomId = [...socket.rooms].find(r => r !== socket.id);
        socket.to(roomId).emit('chat-next-chunk', data);
    });

    socket.on('chat-transfer-complete', () => {
        const roomId = [...socket.rooms].find(r => r !== socket.id);
        socket.to(roomId).emit('chat-transfer-finished');
    });

    socket.on('chat-message', (data) => {
        const roomId = [...socket.rooms].find(r => r !== socket.id);
        socket.to(roomId).emit('incoming-chat', data);
    });

    socket.on('ready-for-next', () => {
        const roomId = [...socket.rooms].find(r => r !== socket.id);
        socket.to(roomId).emit('ready-for-next');
    });

    socket.on('cancel-transfer', () => {
        const roomId = [...socket.rooms].find(r => r !== socket.id);
        const room = roomManager.getRoom(roomId);
        if (room) {
            if (socket.id === room.sender && room.receiver) {
                io.to(room.receiver).emit('transfer-cancelled');
            } else if (socket.id === room.receiver && room.sender) {
                io.to(room.sender).emit('transfer-cancelled');
            }
        }
    });

    socket.on('disconnecting', () => {
        const result = roomManager.leaveRoom(socket.id);
        if (result) {
            socket.to(result.roomId).emit('peer-disconnected');
        }
    });

    socket.on('disconnect', () => {
        console.log(`User disconnected: ${socket.id}`);
    });
});

const PORT = process.env.PORT || 3846;
server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port http://localhost:${PORT}`);
});
