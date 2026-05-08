// Automatically detect the subpath for Socket.io (e.g. /share/socket.io)
const socket = io({ 
    path: window.location.pathname.replace(/\/$/, '') + '/socket.io'
});

// UI Elements
const setupView = null; // Removed in flat structure
const roomView = null; // Removed in flat structure
const roomHeader = document.getElementById('room-header');
const createPanel = document.getElementById('create-panel');
const joinPanel = document.getElementById('join-panel');
const chatPanel = document.getElementById('chat-panel');
const tabCreate = document.getElementById('tab-create');
const tabJoin = document.getElementById('tab-join');
const tabChat = document.getElementById('tab-chat');
const btnCreate = document.getElementById('btn-create');
const btnJoin = document.getElementById('btn-join');
const displayRoomCode = document.getElementById('display-room-code');
const roomStatus = document.getElementById('room-status');
const senderControls = document.getElementById('sender-controls');
const receiverControls = document.getElementById('receiver-controls');
const chatSetup = document.getElementById('chat-setup');
const chatActive = document.getElementById('chat-active');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const btnSendChat = document.getElementById('btn-send-chat');
const btnAttach = document.getElementById('btn-attach');
const chatFileInput = document.getElementById('chat-file-input');
const btnChatCreate = document.getElementById('btn-chat-create');
const btnChatJoin = document.getElementById('btn-chat-join');
const btnChatPaste = document.getElementById('btn-chat-paste');
const chatJoinCode = document.getElementById('chat-join-code');
const progressArea = document.getElementById('progress-area');
const progressBar = document.getElementById('progress-bar');
const statPercent = document.getElementById('stat-percent');
const statSpeed = document.getElementById('stat-speed');
const statStatus = document.getElementById('stat-status');
const fileNameDisplay = document.getElementById('file-name');
const fileSizeDisplay = document.getElementById('file-size');

const chatProgress = document.getElementById('chat-progress');
const chatProgressFill = document.getElementById('chat-progress-fill');
const chatFileName = document.getElementById('chat-file-name');
const chatFilePercent = document.getElementById('chat-file-percent');
const chatDropOverlay = document.getElementById('chat-drop-overlay');
const dropZone = document.getElementById('drop-zone');
const fileInput = document.getElementById('file-input');
const btnCancel = document.getElementById('btn-cancel');

// State
let myRole = null; // 'sender' or 'receiver'
let activeRoomId = null;
let fileQueue = [];
let currentFileIndex = 0;
let currentFile = null;
let offset = 0;
const CHUNK_SIZE = 64 * 1024; // 64KB
let startTime = 0;
let bytesSent = 0;
let bytesReceived = 0;
let lastUpdate = 0;
let lastBytes = 0;
let writableStream = null; // For File System Access API
let isReceiverConnected = false;

// Separate State for Chat Attachments
let chatFileQueue = [];
let chatCurrentFile = null;
let chatOffset = 0;
let chatBytesSent = 0;
let chatBytesReceived = 0;
let chatIncomingMeta = null;
let chatReceivedChunks = [];
let chatChunkQueue = [];
let isChatProcessingQueue = false;
let chatExpectedOffset = 0;
let isChatTransferring = false;

// --- Navigation & UI ---

tabCreate.onclick = () => {
    tabCreate.classList.add('active');
    tabJoin.classList.remove('active');
    tabChat.classList.remove('active');
    createPanel.classList.remove('hidden');
    joinPanel.classList.add('hidden');
    chatPanel.classList.add('hidden');
};

tabJoin.onclick = () => {
    tabJoin.classList.add('active');
    tabCreate.classList.remove('active');
    tabChat.classList.remove('active');
    joinPanel.classList.remove('hidden');
    createPanel.classList.add('hidden');
    chatPanel.classList.add('hidden');
};

tabChat.onclick = () => {
    tabChat.classList.add('active');
    tabCreate.classList.remove('active');
    tabJoin.classList.remove('active');
    chatPanel.classList.remove('hidden');
    createPanel.classList.add('hidden');
    joinPanel.classList.add('hidden');
    
    // Scroll chat
    chatMessages.scrollTop = chatMessages.scrollHeight;
};



function showToast(msg) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerText = msg;
    document.getElementById('toast-container').appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

function copyToClipboard(text) {
    if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text);
    } else {
        const textArea = document.createElement("textarea");
        textArea.value = text;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        textArea.style.top = "-9999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        try {
            document.execCommand('copy');
        } catch (err) {
            console.error('Fallback copy failed', err);
        }
        document.body.removeChild(textArea);
    }
}

document.getElementById('btn-copy').onclick = () => {
    copyToClipboard(displayRoomCode.innerText);
    showToast('Room code copied!');
};

document.getElementById('btn-paste').onclick = async () => {
    try {
        const text = await navigator.clipboard.readText();
        if (text) {
            document.getElementById('join-code').value = text.trim();
            showToast('Code pasted!');
        }
    } catch (err) {
        showToast('Please paste manually');
    }
};

btnChatCreate.onclick = () => btnCreate.click();

btnChatJoin.onclick = () => {
    const code = chatJoinCode.value.trim();
    if (!code) return showToast('Enter code');
    socket.emit('join-room', { roomId: code });
};

btnChatPaste.onclick = async () => {
    try {
        const text = await navigator.clipboard.readText();
        if (text) {
            chatJoinCode.value = text.trim();
            showToast('Code pasted!');
        }
    } catch (err) {
        showToast('Please paste manually');
    }
};

// --- Socket Logic ---

btnCreate.onclick = () => {
    const passwordInput = document.getElementById('create-password');
    const password = passwordInput ? passwordInput.value : null;
    socket.emit('create-room', { password });
};

btnJoin.onclick = () => {
    const roomIdInput = document.getElementById('join-code');
    const passwordInput = document.getElementById('join-password');
    
    const roomId = roomIdInput ? roomIdInput.value.trim().toLowerCase() : '';
    const password = passwordInput ? passwordInput.value : null;
    
    if (!roomId) return showToast('Please enter room code');
    socket.emit('join-room', { roomId, password });
};

// Enter key support
document.getElementById('join-code').onkeyup = (e) => {
    if (e.key === 'Enter') btnJoin.click();
};

socket.on('room-created', (data) => {
    initRoom(data.roomId, 'sender');
});

socket.on('joined-room', (data) => {
    initRoom(data.roomId, data.role);
    appendSystemMsg('You joined the room.');
});

socket.on('error-msg', (msg) => {
    showToast(msg);
});

socket.on('receiver-joined', () => {
    isReceiverConnected = true;
    roomStatus.innerText = 'Peer connected';
    roomStatus.style.background = 'rgba(34, 197, 94, 0.1)';
    roomStatus.style.color = '#22c55e';
    dropZone.classList.remove('disabled');
    showToast('Receiver joined!');
    appendSystemMsg('Peer connected. You can now send files and chat.');
});

socket.on('peer-disconnected', () => {
    isReceiverConnected = false;
    showToast('Peer disconnected');
    resetTransferUI();
    roomStatus.innerText = 'Waiting for peer...';
    roomStatus.style.background = 'rgba(56, 189, 248, 0.1)';
    roomStatus.style.color = '#38bdf8';
    dropZone.classList.add('disabled');
    appendSystemMsg('Peer disconnected.');
});

function initRoom(roomId, role) {
    activeRoomId = roomId;
    myRole = role;
    displayRoomCode.innerText = roomId.toUpperCase();
    roomHeader.classList.remove('hidden');
    
    if (role === 'sender') {
        btnCreate.classList.add('hidden');
        senderControls.classList.remove('hidden');
        isReceiverConnected = false; 
        roomStatus.innerText = 'Waiting for receiver...';
        roomStatus.style.background = 'rgba(56, 189, 248, 0.1)';
        roomStatus.style.color = '#38bdf8';
    } else {
        document.getElementById('join-setup').classList.add('hidden');
        receiverControls.classList.remove('hidden');
        isReceiverConnected = true; // Sender is already there
        roomStatus.innerText = 'Connected to Sender';
        roomStatus.style.background = 'rgba(34, 197, 94, 0.1)';
        roomStatus.style.color = '#22c55e';
    }
    
    chatSetup.classList.add('hidden');
    chatActive.classList.remove('hidden');
}

// --- Chat Logic ---

function appendMessage(msg, type) {
    const msgEl = document.createElement('div');
    msgEl.className = `msg ${type}`;
    msgEl.innerText = msg;
    
    // Copy on click
    if (type !== 'system-msg') {
        msgEl.onclick = () => {
            copyToClipboard(msg);
            showToast('Message copied!');
        };
    }

    chatMessages.appendChild(msgEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function appendSystemMsg(msg) {
    const msgEl = document.createElement('div');
    msgEl.className = 'system-msg';
    msgEl.innerText = msg;
    chatMessages.appendChild(msgEl);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function sendChatMessage() {
    const text = chatInput.value.trim();
    if (!text) return;
    if (!isReceiverConnected) return showToast('Wait for peer to connect!');

    socket.emit('chat-message', { text });
    appendMessage(text, 'sent');
    chatInput.value = '';
}

btnSendChat.onclick = sendChatMessage;

btnAttach.onclick = () => {
    if (!isReceiverConnected) return showToast('Waiting for peer to connect...');
    chatFileInput.click();
};

chatFileInput.onchange = (e) => {
    handleChatFiles(e.target.files);
};

chatInput.onkeyup = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendChatMessage();
    }
};

chatJoinCode.onkeyup = (e) => {
    if (e.key === 'Enter') {
        btnChatJoin.click();
    }
};

// Drag and drop for Chat
chatActive.addEventListener('dragover', (e) => {
    e.preventDefault();
    chatDropOverlay.classList.add('active');
});

chatActive.addEventListener('dragleave', () => {
    chatDropOverlay.classList.remove('active');
});

chatActive.addEventListener('drop', (e) => {
    e.preventDefault();
    chatDropOverlay.classList.remove('active');
    handleChatFiles(e.dataTransfer.files);
});

// Auto-expand textarea
chatInput.oninput = () => {
    chatInput.style.height = 'auto';
    chatInput.style.height = Math.min(chatInput.scrollHeight, 150) + 'px';
};

socket.on('incoming-chat', (data) => {
    appendMessage(data.text, 'received');
    if (!tabChat.classList.contains('active')) {
        tabChat.classList.add('notify');
        showToast('New message received');
    }
});

tabChat.addEventListener('click', () => {
    tabChat.classList.remove('notify');
});

function handleFiles(files) {
    if (!files || files.length === 0) return;
    if (!isReceiverConnected) {
        showToast('Waiting for peer to connect!');
        return;
    }

    fileQueue = Array.from(files);
    currentFileIndex = 0;
    
    senderControls.classList.add('hidden');
    progressArea.classList.remove('hidden');
    
    startNextFile();
}

function startNextFile() {
    if (currentFileIndex >= fileQueue.length) {
        statStatus.innerText = 'All Files Finished!';
        progressBar.style.width = '100%';
        statPercent.innerText = '100%';
        return;
    }

    currentFile = fileQueue[currentFileIndex];
    fileNameDisplay.innerText = `(${currentFileIndex + 1}/${fileQueue.length}) ${currentFile.name}`;
    fileSizeDisplay.innerText = formatSize(currentFile.size);
    
    offset = 0;
    bytesSent = 0;
    startTime = Date.now();
    lastUpdate = startTime;
    lastBytes = 0;
    
    statStatus.innerText = `Streaming file ${currentFileIndex + 1} of ${fileQueue.length}...`;

    socket.emit('start-transfer', {
        name: currentFile.name,
        size: currentFile.size,
        type: currentFile.type
    });

    sendNextChunk();
}

function sendNextChunk() {
    if (offset >= currentFile.size) {
        socket.emit('transfer-complete');
        currentFileIndex++;
        // We now wait for 'ready-for-next' from receiver before starting next file
        statStatus.innerText = 'File finished, waiting for receiver...';
        return;
    }

    const chunk = currentFile.slice(offset, offset + CHUNK_SIZE);
    const reader = new FileReader();
    reader.onload = (e) => {
        const buffer = e.target.result;
        console.log('Sending chunk at offset:', offset);
        socket.emit('file-chunk', { buffer, offset });
        bytesSent += buffer.byteLength;
        updateProgress();
    };
    reader.readAsArrayBuffer(chunk);
}

// Receiver requests next chunk at specific offset
socket.on('next-chunk', (data) => {
    if (myRole === 'sender') {
        offset = data.nextOffset;
        sendNextChunk();
    }
});

socket.on('ready-for-next', () => {
    if (myRole === 'sender') {
        startNextFile();
    }
});

// --- Receiver Logic ---

let incomingMeta = null;
let receivedChunks = [];
let chunkQueue = [];
let isProcessingQueue = false;
let expectedOffset = 0;

async function processQueue() {
    if (isProcessingQueue || chunkQueue.length === 0) return;
    isProcessingQueue = true;

    while (chunkQueue.length > 0) {
        const { buffer, offset } = chunkQueue.shift();
        
        if (offset !== expectedOffset) {
            console.error(`Offset mismatch: expected ${expectedOffset}, got ${offset}`);
            continue; 
        }

        try {
            const data = new Uint8Array(buffer);
            if (writableStream) {
                await writableStream.write(data);
            } else {
                receivedChunks.push(data);
            }
            
            expectedOffset += data.byteLength;
            bytesReceived += data.byteLength;
            updateProgress();
            
            socket.emit('chunk-received', { nextOffset: expectedOffset });
        } catch (err) {
            console.error('Queue processing error:', err);
            showToast('Write error');
        }
    }

    isProcessingQueue = false;
}

socket.on('incoming-file', async (metadata) => {
    console.log('Incoming file metadata:', metadata);
    incomingMeta = metadata;
    fileNameDisplay.innerText = metadata.name;
    fileSizeDisplay.innerText = formatSize(metadata.size);
    chatFileName.innerText = "Receiving: " + metadata.name;
    
    appendMessage(`📂 Peer is sending: ${metadata.name}`, 'system-msg');
    
    receiverControls.classList.add('hidden');
    progressArea.classList.remove('hidden');
    chatProgress.classList.remove('hidden');
    statStatus.innerText = 'Receiving...';
    
    bytesReceived = 0;
    expectedOffset = 0;
    receivedChunks = [];
    chunkQueue = [];

    try {
        if ('showSaveFilePicker' in window) {
            const handle = await window.showSaveFilePicker({
                suggestedName: metadata.name
            });
            writableStream = await handle.createWritable();
        }
    } catch (err) {
        console.error(err);
        showToast('Saving to memory.');
    }

    socket.emit('chunk-received', { nextOffset: 0 });
});

socket.on('chunk-relay', (data) => {
    chunkQueue.push(data);
    processQueue();
});

socket.on('transfer-finished', async () => {
    if (!incomingMeta) return;

    while (isProcessingQueue || chunkQueue.length > 0) {
        await new Promise(r => setTimeout(r, 100));
    }

    appendMessage(`✅ Finished: ${incomingMeta.name}`, 'system-msg');
    statStatus.innerText = 'File Finished!';
    progressBar.style.width = '100%';
    statPercent.innerText = '100%';
    chatProgressFill.style.width = '100%';
    chatFilePercent.innerText = '100%';
    
    setTimeout(() => {
        chatProgress.classList.add('hidden');
    }, 2000);
    
    try {
        if (writableStream) {
            await writableStream.close();
            writableStream = null;
        } else if (receivedChunks.length > 0) {
            const blob = new Blob(receivedChunks, { type: incomingMeta.type });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = incomingMeta.name;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            receivedChunks = [];
        }
        showToast(`Received: ${incomingMeta.name}`);
        appendSystemMsg(`File received: ${incomingMeta.name}`);
    } catch (err) {
        console.error('Finalize error:', err);
    }
    
    statStatus.innerText = 'Waiting for next file...';
    incomingMeta = null;
    
    // Signal sender we are ready for next file
    socket.emit('ready-for-next');
});

// --- Chat Attachment Logic (New/Isolated/Bi-directional) ---

function handleChatFiles(files) {
    if (!files || files.length === 0) return;
    if (!isReceiverConnected) return showToast('Waiting for peer...');

    for (let file of files) {
        chatFileQueue.push(file);
        appendMessage(`📎 You are sending: ${file.name}`, 'system-msg');
    }

    if (!isChatTransferring) {
        startNextChatFile();
    }
}

function startNextChatFile() {
    if (chatFileQueue.length === 0) {
        isChatTransferring = false;
        return;
    }

    isChatTransferring = true;
    chatCurrentFile = chatFileQueue.shift();
    chatOffset = 0;
    chatBytesSent = 0;

    chatProgress.classList.remove('hidden');
    chatFileName.innerText = "Sending: " + chatCurrentFile.name;
    chatProgressFill.style.width = '0%';
    chatFilePercent.innerText = '0%';

    socket.emit('chat-file-metadata', {
        name: chatCurrentFile.name,
        size: chatCurrentFile.size,
        type: chatCurrentFile.type
    });
}

function sendNextChatChunk() {
    if (chatOffset >= chatCurrentFile.size) {
        socket.emit('chat-transfer-complete');
        setTimeout(startNextChatFile, 500);
        return;
    }

    const chunk = chatCurrentFile.slice(chatOffset, chatOffset + CHUNK_SIZE);
    const reader = new FileReader();
    reader.onload = (e) => {
        const buffer = e.target.result;
        socket.emit('chat-file-chunk', { buffer, offset: chatOffset });
        chatBytesSent += buffer.byteLength;
        
        const percent = Math.round((chatBytesSent / chatCurrentFile.size) * 100);
        chatProgressFill.style.width = percent + '%';
        chatFilePercent.innerText = percent + '%';
    };
    reader.readAsArrayBuffer(chunk);
}

socket.on('chat-next-chunk', (data) => {
    chatOffset = data.nextOffset;
    sendNextChatChunk();
});

socket.on('chat-incoming-file', (metadata) => {
    chatIncomingMeta = metadata;
    chatBytesReceived = 0;
    chatExpectedOffset = 0;
    chatReceivedChunks = [];
    chatChunkQueue = [];

    chatProgress.classList.remove('hidden');
    chatFileName.innerText = "Receiving: " + metadata.name;
    chatProgressFill.style.width = '0%';
    chatFilePercent.innerText = '0%';

    appendMessage(`📂 Peer is sending: ${metadata.name}`, 'system-msg');
    socket.emit('chat-chunk-received', { nextOffset: 0 });
});

socket.on('chat-chunk-relay', (data) => {
    chatChunkQueue.push(data);
    processChatQueue();
});

async function processChatQueue() {
    if (isChatProcessingQueue || chatChunkQueue.length === 0) return;
    isChatProcessingQueue = true;

    while (chatChunkQueue.length > 0) {
        const { buffer, offset } = chatChunkQueue.shift();
        if (offset !== chatExpectedOffset) continue;

        const data = new Uint8Array(buffer);
        chatReceivedChunks.push(data);
        chatExpectedOffset += data.byteLength;
        chatBytesReceived += data.byteLength;

        const percent = Math.round((chatBytesReceived / chatIncomingMeta.size) * 100);
        chatProgressFill.style.width = percent + '%';
        chatFilePercent.innerText = percent + '%';

        socket.emit('chat-chunk-received', { nextOffset: chatExpectedOffset });
    }
    isChatProcessingQueue = false;
}

socket.on('chat-transfer-finished', () => {
    appendMessage(`✅ Finished: ${chatIncomingMeta.name}`, 'system-msg');
    
    const blob = new Blob(chatReceivedChunks, { type: chatIncomingMeta.type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = chatIncomingMeta.name;
    a.click();
    
    setTimeout(() => {
        chatProgress.classList.add('hidden');
        URL.revokeObjectURL(url);
    }, 2000);
});

// --- Common Logic ---

btnCancel.onclick = () => {
    if (btnCancel.innerText === 'Start New Transfer') {
        resetTransferUI();
        return;
    }
    socket.emit('cancel-transfer');
    resetTransferUI();
};

socket.on('transfer-cancelled', () => {
    showToast('Transfer cancelled by peer');
    resetTransferUI();
});

function updateProgress() {
    const isSender = myRole === 'sender';
    const totalSize = isSender ? currentFile?.size : incomingMeta?.size;
    const transferred = isSender ? bytesSent : bytesReceived;
    
    if (!totalSize) return;
    
    let percent = Math.round((transferred / totalSize) * 100);
    percent = Math.min(percent, 100);
    
    progressBar.style.width = percent + '%';
    statPercent.innerText = percent + '%';

    const isSending = currentFile !== null;
    chatFileName.innerText = (isSending ? "Sending: " : "Receiving: ") + (isSending ? currentFile.name : (incomingMeta ? incomingMeta.name : 'File'));

    chatProgressFill.style.width = percent + '%';
    chatFilePercent.innerText = percent + '%';

    const now = Date.now();
    const elapsed = (now - lastUpdate) / 1000;
    if (elapsed >= 1) {
        const diff = transferred - lastBytes;
        const speed = diff / elapsed;
        statSpeed.innerText = formatSpeed(speed);
        lastUpdate = now;
        lastBytes = transferred;
    }
}

function resetTransferUI() {
    progressArea.classList.add('hidden');
    roomHeader.classList.add('hidden');
    
    // Reset Chat View
    chatSetup.classList.remove('hidden');
    chatActive.classList.add('hidden');
    chatProgress.classList.add('hidden');
    
    // Keep Chat Tab active
    tabChat.classList.add('active');
    tabCreate.classList.remove('active');
    tabJoin.classList.remove('active');
    chatPanel.classList.remove('hidden');
    createPanel.classList.add('hidden');
    joinPanel.classList.add('hidden');

    // Reset roles and states
    isReceiverConnected = false;
    currentFile = null;
    fileQueue = [];
    
    chatMessages.innerHTML = '<div class="system-msg">Chat is now active. Say hello!</div>';

    // Reset button style
    btnCancel.innerText = 'Cancel Transfer';
    btnCancel.classList.remove('primary-btn');
    btnCancel.classList.add('danger-btn');

    offset = 0;
    bytesSent = 0;
    bytesReceived = 0;
    lastBytes = 0;
    currentFile = null;
    incomingMeta = null;
    progressBar.style.width = '0%';
    if (writableStream) {
        try { writableStream.abort(); } catch(e) {}
    }
    writableStream = null;
    receivedChunks = [];
    chunkQueue = [];
}

function formatSize(bytes) {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function formatSpeed(bytesPerSec) {
    if (bytesPerSec < 1024) return bytesPerSec.toFixed(0) + ' B/s';
    const mbps = bytesPerSec / (1024 * 1024);
    if (mbps < 1) return (bytesPerSec / 1024).toFixed(1) + ' KB/s';
    return mbps.toFixed(2) + ' MB/s';
}
