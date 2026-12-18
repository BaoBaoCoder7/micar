'use strict';

let visionReady;
function loadVision() {
  if (window.handVision) return Promise.resolve(window.handVision);
  if (!visionReady) {
    visionReady = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'vision/hands.js';
      script.onload = () => resolve(window.handVision);
      script.onerror = () => {
        visionReady = null;
        reject(new Error('模型文件加载失败'));
      };
      document.head.append(script);
    });
  }
  return visionReady;
}

async function createTracker() {
  const vision = await loadVision();
  const bytes = data => Uint8Array.from(atob(data), char => char.charCodeAt(0));
  const loader = URL.createObjectURL(new Blob([vision.loader], {type:'text/javascript'}));
  const wasm = URL.createObjectURL(new Blob([bytes(vision.wasm)], {type:'application/wasm'}));
  try {
    return await vision.HandLandmarker.createFromOptions({
      wasmLoaderPath: loader,
      wasmBinaryPath: wasm,
    }, {
      runningMode: 'VIDEO',
      numHands: 1,
      baseOptions: {modelAssetBuffer: bytes(vision.model), delegate: 'CPU'},
    });
  } finally {
    URL.revokeObjectURL(loader);
    URL.revokeObjectURL(wasm);
  }
}

function handMotion() {
  let previous;
  let gesture = '';
  let since = 0;
  let openReady = true;
  let pinchReady = true;
  let lastAction = -Infinity;
  return (points, now, aspect) => {
    if (!points) {
      previous = null;
      gesture = '';
      return '请将手掌放入画面';
    }
    const distance = (a,b) => Math.hypot((points[a].x-points[b].x)*aspect, points[a].y-points[b].y);
    const palm = Math.max(.025, distance(0,9), distance(5,17));
    const gap = distance(4,8)/palm;
    const extended = [8,12,16,20].every(tip => distance(tip,0) > distance(tip-2,0) + .18*palm);
    const pose = gap < .32 ? 'pinch' : extended && gap > .68 ? 'open' : 'neutral';
    if (gesture !== pose) {
      gesture = pose;
      since = now;
    }
    const held = now-since;
    if (held > 135 && gap > .52) pinchReady = true;
    if (held > 165 && !extended) openReady = true;
    if (pose === 'pinch' && pinchReady && held >= 75 && now-lastAction > 300) {
      pulse();
      lastAction = now;
      pinchReady = false;
    }
    if (pose === 'open' && openReady && held >= 210 && now-lastAction > 500) {
      setMode((state.mode+1)%modeButtons.length);
      lastAction = now;
      openReady = false;
    }
    const x = 1-(points[5].x+points[17].x)/2;
    const y = (points[5].y+points[17].y)/2;
    if (previous && pose !== 'pinch') {
      const dx = x-previous.x;
      const dy = y-previous.y;
      if (Math.hypot(dx,dy) < .23) {
        if (Math.abs(dx) > .004) state.targetYaw += dx*5;
        if (Math.abs(dy) > .005) state.targetPitch = clamp(state.targetPitch + dy*3,-1.48,1.48);
      }
    }
    previous = {x,y};
    if (pose === 'pinch') return pinchReady ? '正在捏合' : '引力波已释放';
    if (pose === 'open') return openReady ? '保持张掌' : '收指后可再次切换';
    return '移动手掌旋转';
  };
}

function setupHands() {
  const button = document.querySelector('#camera');
  const panel = document.querySelector('#preview');
  const video = panel.querySelector('video');
  const status = document.querySelector('#gesture-status');
  let session = 0;
  let active = false;
  let frame;
  let tracker;
  function stop(message = '') {
    active = false;
    session++;
    cancelAnimationFrame(frame);
    video.srcObject?.getTracks().forEach(track => track.stop());
    video.srcObject = null;
    tracker?.close();
    tracker = null;
    button.textContent = '开启手势';
    button.setAttribute('aria-pressed','false');
    status.textContent = message;
    video.hidden = true;
    panel.hidden = !message;
  }
  async function enable() {
    const id = ++session;
    active = true;
    button.textContent = '关闭手势';
    button.setAttribute('aria-pressed','true');
    panel.hidden = false;
    video.hidden = true;
    status.textContent = '等待摄像头授权…';
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        stop('请使用 HTTPS 或 localhost 打开');
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {facingMode:'user', width:{ideal:480}, height:{ideal:360}, frameRate:{ideal:24}}, audio:false,
      });
      if (session !== id) {
        stream.getTracks().forEach(track => track.stop());
        return;
      }
      stream.getVideoTracks()[0].onended = () => {
        if (id === session) stop('摄像头已断开');
      };
      video.srcObject = stream;
      video.hidden = false;
      await video.play();
      if (session !== id) return;
      status.textContent = '正在初始化本地手势识别…';
      const model = await createTracker();
      if (session !== id) {
        model.close();
        return;
      }
      tracker = model;
      const process = handMotion();
      let lastScan = -Infinity;
      let previousTime = -1;
      function scan(now) {
        if (session !== id) return;
        if (video.readyState >= 2 && now-lastScan >= 60 && previousTime !== video.currentTime) {
          lastScan = now;
          previousTime = video.currentTime;
          try {
            const result = tracker.detectForVideo(video, now);
            const label = process(result.landmarks[0], now, video.videoWidth/video.videoHeight);
            if (status.textContent !== label) status.textContent = label;
          } catch (error) {
            console.error(error);
            stop('识别中断，请重新开启手势');
            return;
          }
        }
        frame = requestAnimationFrame(scan);
      }
      frame = requestAnimationFrame(scan);
    } catch (error) {
      if (session !== id) return;
      console.error(error);
      stop(error.name === 'NotAllowedError' ? '请允许摄像头权限后重试' :
        video.srcObject ? '模型加载失败，请检查 vision 目录' : '摄像头不可用，请检查设备');
    }
  }
  button.addEventListener('click', () => active ? stop() : enable());
  window.addEventListener('pagehide', () => stop());
}
