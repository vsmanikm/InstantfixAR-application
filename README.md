
# InstantFixAR

A minimal **web-based remote assistance** app with **AR-style annotations** over a live video stream. Users share their camera feed, and Technicians draw guidance overlays on top of the user's video.

## Features (MVP)
- Real-time **WebRTC** video/audio between User and Technician (peer-to-peer)
- **Socket.IO** signaling server
- **Canvas overlay** for Technician annotations (color, width, undo, clear)
- Works locally in Chrome/Edge/Firefox

## Prerequisites
- Node.js **v18+** and npm
- A desktop browser that supports WebRTC (Chrome recommended)

## Quick Start
```bash
# 1) Install dependencies
npm install

# 2) Run the server
npm start

# 3) Open the app
# In two separate browser windows (or machines), open:
# http://localhost:3000
```

## How to use
1. In Window A, select **Role = User**, enter a room code (e.g., `12345`), click **Join**. Grant camera/mic permissions.
2. In Window B, select **Role = Technician**, enter the **same room code**, click **Join**. Grant mic permission.
3. Once connected, the Technician can draw on the overlay. The strokes appear on both sides.
4. Use **Undo** / **Clear** to manage annotations; **Toggle Camera/Mic** to enable/disable local tracks.

## Notes
- This MVP uses Google's public STUN server for NAT traversal. For wider network compatibility, add a TURN server.
- Annotation synchronization is sent via Socket.IO (simpler than WebRTC data channels for an MVP).
- Security/auth is not included; use only in trusted environments.

## Project Structure
```
InstantFixAR/
├── package.json
├── server.js
└── public/
    ├── index.html
    ├── style.css
    ├── app.js
    ├── webrtc.js
    └── ar-overlay.js
```

## Next steps / Extensions
- User authentication and role-based access
- **TURN** server (e.g., coturn) for reliable connectivity
- Object detection with **TensorFlow.js** to auto-label parts/tools
- Marker-based AR (e.g., **AR.js**) for 3D-aligned overlays
- Recording sessions and exporting annotated frames
- Mobile-friendly UI and responsive controls
