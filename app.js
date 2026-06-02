
const socket = io();

const els = {
  roomInput: document.getElementById('room'),
  roleSelect: document.getElementById('role'),
  joinBtn: document.getElementById('joinBtn'),
  status: document.getElementById('status'),
  joinSection: document.getElementById('join-section'),
  callSection: document.getElementById('call-section'),
  localVideo: document.getElementById('localVideo'),
  remoteVideo: document.getElementById('remoteVideo'),
  overlay: document.getElementById('overlay'),
  colorPicker: document.getElementById('colorPicker'),
  widthPicker: document.getElementById('widthPicker'),
  undoBtn: document.getElementById('undoBtn'),
  clearBtn: document.getElementById('clearBtn'),
  toggleCamBtn: document.getElementById('toggleCam'),
  toggleMicBtn: document.getElementById('toggleMic'),
  drawToolbar: document.getElementById('drawToolbar')
};

// Role button wiring: update hidden `#role` input when a button is clicked
const roleButtons = document.querySelectorAll('.role-btn');
if (roleButtons && roleButtons.length) {
  roleButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      roleButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      if (els.roleSelect) els.roleSelect.value = btn.dataset.role;
    });
  });
}

const msgEls = {
  textInput: document.getElementById('textMessage'),
  sendBtn: document.getElementById('sendMsgBtn'),
  messagesContainer: document.getElementById('messages')
};
if (msgEls) msgEls.clearBtn = document.getElementById('clearMsgsBtn');
if (msgEls) msgEls.viewBtn = document.getElementById('viewUserCamBtn');

const videoWrapper = document.querySelector('.video-wrapper');

els.joinBtn.addEventListener('click', async () => {
  const room = (els.roomInput.value || '').trim();
  const role = els.roleSelect.value;
  if (!room) {
    els.status.textContent = 'Enter a room code';
    return;
  }
  els.joinSection.classList.add('hidden');
  els.callSection.classList.remove('hidden');

  await rtc.init({
    localVideo: els.localVideo,
    remoteVideo: els.remoteVideo,
    status: els.status,
    toggleCamBtn: els.toggleCamBtn,
    toggleMicBtn: els.toggleMicBtn,
  });
  // Initialize overlay before connecting so Technician composite stream can be used
  overlay.init({ canvasEl: els.overlay, userRole: role, ioSocket: socket, roomCode: room });
  overlay.fitCanvasToVideo();
  rtc.connect(socket, room, role);
  if (role === 'Technician') {
    els.drawToolbar.style.display = 'flex';
  } else {
    els.drawToolbar.style.display = 'none';
  }
  // show messages container for both roles
  if (msgEls.messagesContainer) msgEls.messagesContainer.style.display = 'block';
});

els.colorPicker.addEventListener('input', (e) => overlay.setColor(e.target.value));
els.widthPicker.addEventListener('input', (e) => overlay.setWidth(e.target.value));
els.undoBtn.addEventListener('click', () => overlay.undo());
els.clearBtn.addEventListener('click', () => overlay.clearAll());

// Messaging (Technician -> user)
if (msgEls.sendBtn) {
  msgEls.sendBtn.addEventListener('click', () => {
    const text = (msgEls.textInput.value || '').trim();
    const room = (els.roomInput.value || '').trim();
    if (!text || !room) return;
    socket.emit('message', { room, text });
    // show local copy for Technician
    appendMessage(text, 'Technician');
    msgEls.textInput.value = '';
  });
}

// Clear messages button (Technician only toolbar shows for Technician)
if (msgEls.clearBtn) {
  msgEls.clearBtn.addEventListener('click', () => {
    const room = (els.roomInput.value || '').trim();
    if (!room) return;
    socket.emit('clear-messages', { room });
    clearMessages();
  });
}

// View User Camera: Technician requests user's camera and toggles focused view
if (msgEls.viewBtn) {
  msgEls.viewBtn.addEventListener('click', () => {
    const room = (els.roomInput.value || '').trim();
    if (!room) return;
    // toggle focused class locally
    const active = msgEls.viewBtn.classList.toggle('active');
    if (videoWrapper) videoWrapper.classList.toggle('focused', active);
    socket.emit('request-camera', { room });
    // Technician receives camera stream via WebRTC, server will notify when user agrees
  });
}

// On user side: when receiving a request, prompt to allow camera sharing
socket.on('request-camera', async () => {
  // If this client is a user, show a confirm dialog; otherwise ignore
  const roleVal = document.getElementById('role') ? document.getElementById('role').value : null;
  if (roleVal !== 'user') return;
  const allow = confirm('A Technician requested to view your camera. Allow?');
  if (!allow) return;
  try {
    // Ensure user local camera is enabled
    await rtc.toggleCamera();
    // If local stream wasn't started, ensure getLocalStream will request it when needed
    socket.emit('camera-shared', { room: (els.roomInput.value || '').trim() });
    alert('Camera is now enabled and shared with Technician.');
  } catch (err) {
    console.error('Could not enable camera', err);
  }
});

socket.on('camera-shared', ({ /* from */ }) => {
  // Show a small status note to Technician in status area
  if (els.status) els.status.textContent = 'User enabled camera';
});

socket.on('message', ({ text, role: senderRole }) => {
  appendMessage(text, senderRole || 'Technician');
});

socket.on('clear-messages', () => {
  clearMessages();
});

function appendMessage(text, senderRole) {
  const c = msgEls.messagesContainer;
  if (!c) return;
  const el = document.createElement('div');
  el.className = 'message ' + (senderRole === 'Technician' ? 'from-Technician' : 'from-user');
  el.textContent = text;
  c.appendChild(el);
  // keep most recent visible
  c.scrollTop = c.scrollHeight;
}

function clearMessages() {
  const c = msgEls.messagesContainer;
  if (!c) return;
  c.innerHTML = '';
}

els.toggleCamBtn.addEventListener('click', () => rtc.toggleCamera());
els.toggleMicBtn.addEventListener('click', () => rtc.toggleMic());
