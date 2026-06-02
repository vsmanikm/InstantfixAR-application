
// Simple WebRTC Technician using Socket.IO for signaling
const rtc = (() => {
  let pc = null;
  let localStream = null;
  let remoteStream = null;
  let socket = null;
  let room = null;
  let role = null; // 'user' or 'Technician'

  const config = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' }
    ]
  };

  const els = {
    localVideo: null,
    remoteVideo: null,
    status: null,
    toggleCamBtn: null,
    toggleMicBtn: null,
  };

  async function init(elements) {
    Object.assign(els, elements);
  }

  function connect(ioSocket, r, userRole) {
    socket = ioSocket;
    room = r;
    role = userRole;
    console.log('Joining room:', room, role);
    socket.emit('join', { room, userRole: role });

    socket.on('room-info', ({ count }) => {
      setStatus(`Room ${room}: ${count} participant(s)`);
    });

    socket.on('ready', async () => {
  setStatus('Room is ready. Establishing connection...');

  setupPeer();

  if (role.toLowerCase() === 'technician') {
    await createOffer();
  }
});

    socket.on('offer', async ({ sdp }) => {
      if (!pc) setupPeer();
      await pc.setRemoteDescription(sdp);
      const stream = await getLocalStream();
      stream.getTracks().forEach(t => pc.addTrack(t, stream));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('answer', { room, sdp: pc.localDescription });
    });

    socket.on('answer', async ({ sdp }) => {
      await pc.setRemoteDescription(sdp);
    });

    socket.on('candidate', async ({ candidate }) => {
      try {
        await pc.addIceCandidate(candidate);
      } catch (err) {
        console.error('Error adding ICE candidate', err);
      }
    });

    socket.on('peer-disconnected', () => {
      setStatus('Peer disconnected');
    });
  }

  function setStatus(msg) { if (els.status) els.status.textContent = msg; }

  async function setupPeer() {
    pc = new RTCPeerConnection(config);
    remoteStream = new MediaStream();
    if (els.remoteVideo) {
      console.log("Assigning remote stream...");
      els.remoteVideo.srcObject = remoteStream;
}else {
  console.error("remotevideo element not found");
}
    pc.ontrack = (event) => {
      event.streams[0].getTracks().forEach(t => remoteStream.addTrack(t));
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        socket.emit('candidate', { room, candidate: event.candidate });
      }
    };

    // If Technician, prefer sending a composited stream (remote video + annotations)
    try {
      if (role.toLowerCase() === 'technician' && window.overlay && typeof window.overlay.startComposite === 'function'){
        // start composite and capture its stream
        const compStream = window.overlay.startComposite(15);
        // add composite video tracks
        compStream.getVideoTracks().forEach(t => pc.addTrack(t, compStream));
        // still capture microphone from user for audio
        const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioStream.getAudioTracks().forEach(t => pc.addTrack(t, audioStream));
        // also show the composite locally in the localVideo element (optional)
        if (els.localVideo) els.localVideo.srcObject = compStream;
        return;
      }
    } catch (err) {
      console.warn('Composite stream not available, falling back to camera:', err);
    }

    const stream = await getLocalStream();
    // Add local tracks (user shares cam+mic; Technician shares mic only)
    stream.getTracks().forEach(t => pc.addTrack(t, stream));
  }

  async function getLocalStream() {
    if (localStream) return localStream;
    try {
      localStream = await navigator.mediaDevices.getUserMedia({
  video: true,
  audio: true
});

      if (els.localVideo) {
  els.localVideo.srcObject = localStream;
}
      return localStream;
    } catch (err) {
      console.error('getUserMedia error:', err);
      setStatus('Could not access camera/microphone. Check browser permissions.');
      throw err;
    }
  }

  async function createOffer() {
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit('offer', { room, sdp: pc.localDescription });
  }

  function toggleCamera() {
    if (!localStream) return;
    localStream.getVideoTracks().forEach(track => track.enabled = !track.enabled);
  }

  function toggleMic() {
    if (!localStream) return;
    localStream.getAudioTracks().forEach(track => track.enabled = !track.enabled);
  }

  return { init, connect, toggleCamera, toggleMic };
})();
