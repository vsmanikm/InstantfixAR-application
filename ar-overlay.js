
// Canvas-based AR-style overlay (annotations). Technician draws, events mirrored to User.
const overlay = (() => {
  let canvas, ctx;
  let drawing = false;
  let strokes = [];
  let currentStroke = null;
  let role = 'user';
  let socket = null;
  let room = null;
  let color = '#ff0000';
  let width = 5;
  let compositeCanvas = null;
  let compositeCtx = null;
  let compositeFps = 15;
  let compositeRunning = false;

  function init({ canvasEl, userRole, ioSocket, roomCode }) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d');
    role = userRole;
    socket = ioSocket;
    room = roomCode;
    fitCanvasToVideo();
    
    // Ensure canvas appears on top of video
    canvas.style.zIndex = '10';
    canvas.style.position = 'absolute';
    canvas.style.left = '0';
    canvas.style.top = '0';
    
    window.addEventListener('resize', fitCanvasToVideo);
    // Also fit canvas when video loads
    const video = document.getElementById('remoteVideo');
    if (video) {
      video.addEventListener('loadedmetadata', fitCanvasToVideo);
    }
    
    bindSocket();

    if (role === 'Technician') {
      enableDrawing();
    } else {
      disableDrawing();
    }

    // create composite canvas used to merge video + overlay into a single MediaStream
    ensureCompositeCanvas();
  }

  function bindSocket() {
    socket.on('draw', ({ stroke }) => {
      strokes.push(stroke);
      redraw();
    });
    socket.on('clear', () => { strokes = []; clearCanvas(); });
    socket.on('undo', () => { strokes.pop(); redraw(); });
  }

  function setColor(c) { color = c; }
  function setWidth(w) { width = Number(w); }

  function normalizePoint(x, y) {
    return { x: x / canvas.width, y: y / canvas.height };
  }
  function denormalizePoint(p) {
    return { x: p.x * canvas.width, y: p.y * canvas.height };
  }

  function enableDrawing() {
    canvas.style.pointerEvents = 'auto';
    canvas.style.cursor = 'crosshair';
    canvas.addEventListener('mousedown', onDown);
    canvas.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    canvas.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
  }
  function disableDrawing() {
    canvas.style.pointerEvents = 'none';
    canvas.style.cursor = 'default';
  }

  function onDown(e) {
    drawing = true;
    currentStroke = { color, width, points: [] };
    const rect = canvas.getBoundingClientRect();
    currentStroke.points.push(normalizePoint(e.clientX - rect.left, e.clientY - rect.top));
  }
  function onMove(e) {
    if (!drawing) return;
    const rect = canvas.getBoundingClientRect();
    currentStroke.points.push(normalizePoint(e.clientX - rect.left, e.clientY - rect.top));
    redrawCurrent();
  }
  function onUp() {
    if (!drawing) return;
    drawing = false;
    strokes.push(currentStroke);
    socket.emit('draw', { room, stroke: currentStroke });
    currentStroke = null;
  }

  function onTouchStart(e) {
    e.preventDefault();
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    drawing = true;
    currentStroke = { color, width, points: [] };
    currentStroke.points.push(normalizePoint(t.clientX - rect.left, t.clientY - rect.top));
  }
  function onTouchMove(e) {
    e.preventDefault();
    if (!drawing) return;
    const t = e.touches[0];
    const rect = canvas.getBoundingClientRect();
    currentStroke.points.push(normalizePoint(t.clientX - rect.left, t.clientY - rect.top));
    redrawCurrent();
  }
  function onTouchEnd(e) {
    if (!drawing) return;
    drawing = false;
    strokes.push(currentStroke);
    socket.emit('draw', { room, stroke: currentStroke });
    currentStroke = null;
  }

  function redrawCurrent() {
    clearCanvas();
    redraw();
    if (!currentStroke) return;
    drawStroke(currentStroke);
  }

  function drawStroke(stroke) {
    ctx.strokeStyle = stroke.color;
    ctx.lineWidth = stroke.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    const start = denormalizePoint(stroke.points[0]);
    ctx.moveTo(start.x, start.y);
    for (let i = 1; i < stroke.points.length; i++) {
      const p = denormalizePoint(stroke.points[i]);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
  }

  function redraw() {
    clearCanvas();
    for (const s of strokes) drawStroke(s);
  }

  function clearCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  }

  function undo() {
    strokes.pop();
    socket.emit('undo', { room });
    redraw();
  }
  function clearAll() {
    strokes = [];
    socket.emit('clear', { room });
    clearCanvas();
  }

  function ensureCompositeCanvas() {
    if (compositeCanvas) return;
    compositeCanvas = document.createElement('canvas');
    compositeCanvas.style.display = 'none';
    compositeCtx = compositeCanvas.getContext('2d');
    // append to document so captureStream works reliably in some browsers
    document.body.appendChild(compositeCanvas);
    fitCompositeSize();
  }

  function fitCompositeSize() {
    const video = document.getElementById('remoteVideo');
    if (!video || !compositeCanvas) return;
    const wrapper = video.parentElement;
    const wrapRect = wrapper.getBoundingClientRect();
    const vidRect = video.getBoundingClientRect();
    const width = Math.max(0, Math.round(vidRect.width));
    const height = Math.max(0, Math.round(vidRect.height));
    compositeCanvas.width = width;
    compositeCanvas.height = height;
    compositeCanvas.style.width = width + 'px';
    compositeCanvas.style.height = height + 'px';
  }

  function startComposite(fps = 15) {
    ensureCompositeCanvas();
    compositeFps = fps;
    fitCompositeSize();
    if (compositeRunning) return compositeCanvas.captureStream(compositeFps);
    compositeRunning = true;
    (function loop() {
      if (!compositeRunning) return;
      drawCompositeFrame();
      requestAnimationFrame(loop);
    })();
    return compositeCanvas.captureStream(compositeFps);
  }

  function stopComposite() {
    compositeRunning = false;
    if (compositeCanvas && compositeCanvas.parentElement) compositeCanvas.parentElement.removeChild(compositeCanvas);
    compositeCanvas = null;
    compositeCtx = null;
  }

  function drawCompositeFrame() {
    const video = document.getElementById('remoteVideo');
    if (!video || !compositeCtx || !canvas) return;
    // clear
    compositeCtx.clearRect(0, 0, compositeCanvas.width, compositeCanvas.height);
    // draw current video frame scaled to composite size
    try {
      compositeCtx.drawImage(video, 0, 0, compositeCanvas.width, compositeCanvas.height);
    } catch (e) {
      // video may not be ready yet
    }
    // draw overlay strokes (canvas contains strokes sized to video area)
    compositeCtx.drawImage(canvas, 0, 0, compositeCanvas.width, compositeCanvas.height);
  }

  function fitCanvasToVideo() {
    // Make canvas match the visible video element area (not the full wrapper)
    const video = document.getElementById('remoteVideo');
    if (!video) return;
    const wrapper = video.parentElement;
    const wrapRect = wrapper.getBoundingClientRect();
    const vidRect = video.getBoundingClientRect();

    // compute video position relative to wrapper
    const left = Math.max(0, vidRect.left - wrapRect.left);
    const top = Math.max(0, vidRect.top - wrapRect.top);
    const width = Math.max(0, vidRect.width);
    const height = Math.max(0, vidRect.height);

    // set canvas pixel size to match visible video area
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);

    // position canvas inside wrapper so it overlays only the video image
    canvas.style.position = 'absolute';
    canvas.style.left = left + 'px';
    canvas.style.top = top + 'px';
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    canvas.style.zIndex = '10';
    canvas.style.pointerEvents = role === 'Technician' ? 'auto' : 'none';
    // redraw strokes to the new size
    redraw();
    // also update composite canvas size if present
    fitCompositeSize();
  }

  return { init, setColor, setWidth, undo, clearAll, fitCanvasToVideo, startComposite, stopComposite };
})();
