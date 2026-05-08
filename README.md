# VibeChat - Secure P2P Messaging & Instant File Sharing

VibeChat is a high-performance, privacy-focused P2P chat utility designed for direct communication and storage-free file sharing. Built for ultra-lightweight hosting (like t2.micro/t3.micro instances), it uses Node.js and Socket.io to relay messages and stream files directly between peers without ever storing data on the server.

## 🚀 Key Features
- **Pure P2P Experience**: Messaging and files flow directly between users.
- **Zero Storage Architecture**: Files are streamed in 64KB chunks. The server never writes data to disk or holds large files in memory.
- **Instant Attachments**: Share files of any size via chat. Supports drag-and-drop directly into the messaging window.
- **Privacy First**: No message history is saved on the server. Once the session ends, the data is gone.
- **Premium UI**: Modern dark mode with glassmorphism aesthetics, built for both desktop and mobile.
- **Secure Handshake**: Simple 4-digit room codes for instant, private connections.

---

## 🛠 Production Deployment Guide (EC2)

### 1. Initial Server Setup
Connect to your EC2 instance (Ubuntu recommended) and run:
```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
sudo apt-get install -y nodejs
```

### 2. Project Setup
```bash
mkdir vibe-chat && cd vibe-chat
# Copy project files here
npm install --production
```

### 3. Process Management (PM2)
```bash
sudo npm install -g pm2
pm2 start server.js --name "vibe-chat"
pm2 save
pm2 startup
```

### 4. Reverse Proxy (Nginx) & SSL
For the best experience (including support for the **File System Access API**), we recommend using Nginx with an SSL certificate.

```bash
sudo apt install nginx -y
# Configure Nginx to proxy to port 3846 (or your custom port)
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d yourdomain.com
```

---

## ⚡ Performance Optimization
- **Zero-Copy Forwarding**: The Node.js server relays binary chunks without modification, keeping CPU and RAM usage minimal even on `t2.micro` instances.
- **Backpressure Control**: The sender utilizes a custom acknowledgement system to ensure chunks aren't sent faster than the receiver can process them.
- **Binary Native**: Uses Socket.io binary support to avoid the overhead of Base64 encoding.

## 🛡 Security
- **Rate Limiting**: Integrated `express-rate-limit` to prevent room code brute-forcing.
- **Ephemeral Sessions**: Rooms and data are strictly in-memory and transient.
- **Secure Contexts**: Includes fallback mechanisms for clipboard and sharing features in non-HTTPS environments.

## 📄 License
MIT License - Free to use and modify.
