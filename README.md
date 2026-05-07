# VibeShare - Lightweight P2P Live Streaming File Transfer

VibeShare is a high-performance, low-memory file sharing utility designed for EC2 instances (t2.micro/t3.micro). It uses Node.js and Socket.io to stream files directly from a sender to a receiver without ever storing them on the server's disk or memory.

## Features
- **Zero Storage**: Files are streamed in 64KB chunks. The server acts only as a packet forwarder.
- **Large File Support**: Successfully handles files over 5GB using the browser's File System Access API.
- **Modern UI**: Dark mode, responsive design, and glassmorphism aesthetics.
- **Secure**: Random room codes, optional passwords, and rate limiting.
- **Live Stats**: Real-time progress and transfer speed indicators.

---

## Production Deployment Guide (EC2)

### 1. Initial Server Setup
Connect to your EC2 instance (Ubuntu recommended) and run:
```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_lts.x | sudo -E bash -
sudo apt-get install -y nodejs
```

### 2. Project Setup
```bash
mkdir vibe-share && cd vibe-share
# Copy project files here
npm install --production
```

### 3. Process Management (PM2)
Install PM2 to keep the app running forever:
```bash
sudo npm install -g pm2
pm2 start server.js --name "vibe-share"
pm2 save
pm2 startup
```

### 4. Reverse Proxy (Nginx)
Install Nginx:
```bash
sudo apt install nginx -y
```
Create a config file `/etc/nginx/sites-available/vibe-share`:
```nginx
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```
Enable the site:
```bash
sudo ln -s /etc/nginx/sites-available/vibe-share /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### 5. SSL (Let's Encrypt)
```bash
sudo apt install certbot python3-certbot-nginx -y
sudo certbot --nginx -d yourdomain.com
```

---

## Optimization for t2.micro
- **Binary Transfer**: Socket.io handles binary data natively, reducing CPU overhead of base64 encoding.
- **Backpressure**: The sender waits for a `chunk-received` signal before sending the next 64KB chunk, preventing the EC2 network buffer from overflowing.
- **Static Assets**: Nginx serves static files (HTML/CSS/JS) faster than Node.js. In production, you can point Nginx `location /` to the `public` folder and proxy only `/socket.io`.

## Security
- `helmet`: Sets various HTTP headers for security.
- `express-rate-limit`: Prevents brute-forcing room codes.
- Input Sanitization: All room IDs and passwords are treated as literals.
