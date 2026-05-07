const crypto = require('crypto');

class RoomManager {
    constructor() {
        this.rooms = new Map();
        this.words = [
            'fast', 'ship', 'vibe', 'wave', 'blue', 'core', 'sync', 'pure', 'flow', 'free',
            'glow', 'safe', 'bond', 'link', 'data', 'send', 'file', 'drop', 'snap', 'jump',
            'dash', 'bolt', 'zoom', 'easy', 'cool', 'rock', 'star', 'neon', 'zero', 'hero',
            'king', 'gold', 'silk', 'soft', 'mint', 'calm', 'wind', 'rain', 'snow', 'fire',
            'lava', 'moon', 'suns', 'stay', 'peak', 'path', 'road', 'trip', 'land', 'base',
            'grow', 'leaf', 'root', 'tree', 'pine', 'wood', 'lake', 'tide', 'surf', 'palm',
            'dawn', 'dusk', 'noon', 'mist', 'haze', 'dust', 'wild', 'kind', 'true', 'good',
            'best', 'rare', 'bold', 'dark', 'lite', 'open', 'shut', 'play', 'sing', 'song',
            'word', 'text', 'code', 'book', 'page', 'idea', 'mind', 'soul', 'life', 'time',
            'year', 'week', 'date', 'hour', 'near', 'side', 'area', 'zone', 'grid', 'part'
        ];
        // Cleanup interval: check every 5 minutes
        setInterval(() => this.cleanup(), 5 * 60 * 1000);
    }

    createRoom(password = null) {
        let roomId;
        
        // Generate a unique 4-digit numeric code
        do {
            roomId = Math.floor(1000 + Math.random() * 9000).toString();
        } while (this.rooms.has(roomId));

        const room = {
            id: roomId,
            password: password,
            sender: null,
            receiver: null,
            transferActive: false,
            createdAt: Date.now(),
            lastActivity: Date.now()
        };
        this.rooms.set(roomId, room);
        return room;
    }

    getRoom(roomId) {
        return this.rooms.get(roomId);
    }

    joinRoom(roomId, socketId, password) {
        const room = this.rooms.get(roomId);
        if (!room) return { error: 'Room not found' };
        
        if (room.password && room.password !== password) {
            return { error: 'Invalid password' };
        }

        if (room.sender && room.receiver) {
            return { error: 'Room is full' };
        }

        // First one to join is sender, second is receiver
        if (!room.sender) {
            room.sender = socketId;
            room.lastActivity = Date.now();
            return { role: 'sender', room };
        } else {
            room.receiver = socketId;
            room.lastActivity = Date.now();
            return { role: 'receiver', room };
        }
    }

    leaveRoom(socketId) {
        for (const [roomId, room] of this.rooms.entries()) {
            if (room.sender === socketId || room.receiver === socketId) {
                if (room.sender === socketId) room.sender = null;
                if (room.receiver === socketId) room.receiver = null;
                
                // If both left, room will be cleaned up soon or immediately
                if (!room.sender && !room.receiver) {
                    this.rooms.delete(roomId);
                } else {
                    room.transferActive = false;
                    room.lastActivity = Date.now();
                }
                return { roomId, room };
            }
        }
        return null;
    }

    cleanup() {
        const now = Date.now();
        const timeout = 30 * 60 * 1000; // 30 minutes inactivity
        for (const [roomId, room] of this.rooms.entries()) {
            if (now - room.lastActivity > timeout) {
                this.rooms.delete(roomId);
            }
        }
    }
}

module.exports = new RoomManager();
