'use strict';

const canvas = document.querySelector('#space');
const sceneNames = ['引力视界', '银河系', '磁暴极光', '太阳系'];
const descriptions = [
  ['灼热星尘不断坠入黑暗，', '在边缘划出一道发亮的轨道。'],
  ['星尘沿四道旋臂展开，', '蓝白恒星在银心外聚散。'],
  ['带电星尘绕过磁极，', '在空中撑开青绿与洋红的光幕。'],
  ['八颗行星环绕太阳公转，', '轨道间距与星体大小按示意比例展示。'],
];
const modeLabels = ['ACCRETION', 'SPIRAL GALAXY', 'AURORA STORM', 'SOLAR SYSTEM'];
const accents = ['#b7a5ff', '#90caff', '#6df7ce', '#ffcd88'];
const modeButtons = [...document.querySelectorAll('[data-mode]')];
const pauseButton = document.querySelector('#pause');
const energy = document.querySelector('#energy');
const state = {
  mode: 1,
  weights: [0, 1, 0, 0],
  yaw: 0,
  pitch: -0.89,
  targetYaw: 0,
  targetPitch: -0.89,
  zoom: 1,
  targetZoom: 1,
  time: 0,
  pulseAge: 5,
  paused: matchMedia('(prefers-reduced-motion: reduce)').matches,
};
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const particleVertex = `#version 300 es
precision highp float;
layout(location=0) in vec4 seed;
uniform vec4 uWeights;
uniform float uTime, uWave, uZoom, uPitch, uYaw, uHeight, uAspect;
uniform vec2 uCenter;
out vec3 color;
out float power, style, behind, shadow;
mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
const float TAU = 6.2831853;

void main() {
  float a = seed.x * TAU;
  float t = seed.y;
  float s = seed.z;
  float b = seed.w;
  float knots = .60 + .40 * sin(a * 11.0 + t * 32.0);
  float r = .31 + pow(t, 1.63) * 2.55;
  float spin = a + (0.24 / (r + .32)) * uTime + 2.2 * log(r + .25);
  r += .075 * sin(a * 4.0 + t * 19.0) * t;
  vec3 disk = vec3(r*cos(spin), (s-.5) * (.045 + t*t*.44), r*sin(spin));
  vec3 diskColor = mix(vec3(1.0,.57,.31), vec3(.39,.29,1.0), smoothstep(.06,.77,t));
  float filament = pow(.5+.5*cos(t*69.0 + spin*2.0), 7.0);
  float hotSide = .61 + .39*cos(spin+.85);
  diskColor = mix(diskColor, vec3(1.0,.76,.48), (.32*filament + pow(s,9.0)*.7)*(1.0-t*.68));
  float diskLight = (.79 - .48*t) * knots + filament*hotSide*.68*(1.0-t*.52);

  if (b > .987) {
    float jet = pow(t, 1.55);
    float cone = .043 + jet * .22;
    disk = vec3(cos(spin * 3.0) * cone * s, (b > .994 ? -1.0 : 1.0) * (jet * 2.1 + .25), sin(spin * 3.0) * cone * s);
    diskColor = vec3(.59,.49,1.0);
    diskLight = .20 * (1.0 - jet);
  }

  float g = pow(t, 1.38) * 2.88;
  float arm = floor(seed.x * 4.0) * TAU * .25;
  float spread = (fract(seed.x*4.0)-.5) * (.34 + 1.44*b*b);
  float ga = arm + 3.4 * log(1.0+g) + spread + .086*uTime/(.82+g);
  vec3 galaxy = vec3(g*cos(ga), (s-.5)*(.045+.28*exp(-2.0*g)), g*sin(ga));
  vec3 galaxyColor = mix(vec3(1.0,.83,.54), vec3(.28,.69,1.0), smoothstep(.23,1.72,g));
  galaxyColor = mix(galaxyColor, vec3(.72,.38,1.0), smoothstep(.45,.97,s)*.67);
  if (b > .96) galaxy.y += (b-.98)*23.0 * (1.0-t*.6);

  float lane = floor(t * 5.0);
  float layer = fract(t * 5.0);
  float ra = a + .09*uTime + lane*.16;
  float ar = 1.01 + lane*.29 + .20*sin(ra*3.0+lane*.7) + (s-.5)*.19;
  float curtain = sin(ra*2.0 + lane*.82) * .45 + sin(ra*5.0 + uTime*.55) * .26;
  vec3 aurora = vec3(ar*cos(ra), curtain + (layer-.38)*(1.1+.34*sin(ra*3.0)), ar*sin(ra));
  vec3 auroraColor = mix(vec3(.09,1.0,.62), vec3(.51,.28,1.0), smoothstep(.18,.87,layer));
  auroraColor = mix(auroraColor, vec3(1.0,.33,.66), pow(layer,5.0)*.8);

  vec3 p = disk*uWeights.x + galaxy*uWeights.y + aurora*uWeights.z;
  color = diskColor*uWeights.x + galaxyColor*uWeights.y + auroraColor*uWeights.z;
  float belt = b < .83 ? 1.33 + .19*(t-.5) : 3.02 + .36*(t-.5);
  float orbit = a + uTime*.16/pow(belt,1.5);
  p += vec3(belt*cos(orbit), (s-.5)*.06, belt*sin(orbit))*uWeights.w;
  color += vec3(.72,.64,.53)*uWeights.w;
  float radius = length(p);
  float wave = exp(-pow(abs(radius - uWave * 2.35) * 4.6, 2.0)) * exp(-uWave*.84);
  p += normalize(p + vec3(.001)) * wave * .24;
  p.xz = turn(uYaw) * p.xz;
  p.yz = turn(uPitch) * p.yz;
  float perspective = 6.65 / (6.65 - p.z);
  vec2 view = p.xy * (.397 * uZoom * perspective);
  gl_Position = vec4(view.x/uAspect + uCenter.x, view.y + uCenter.y, 0., 1.);
  float glint = pow(fract(b * 37.73 + s * .67), 18.0);
  float twinkle = .76 + .24 * sin(uTime * (1.0+s*5.0) + a*57.0);
  gl_PointSize = clamp((1.15 + glint * 4.8 + .69 * wave) * uHeight/740.0 * perspective, 1., 10.);
  power = (diskLight*uWeights.x + (.67 + .44*exp(-g))*uWeights.y +
    (.32 + .41*pow(1.0-layer,2.0))*uWeights.z + .15*step(.92,s)*uWeights.w) * (.28 + glint*.95) * twinkle + wave*.47;
  style = glint;
  behind = float(p.z < 0.0) * uWeights.x;
  shadow = .115 * uZoom * uHeight;
}
`;

const particleFragment = `#version 300 es
precision highp float;
uniform vec2 uOrigin;
in vec3 color;
in float power, style, behind, shadow;
out vec4 frag;
void main() {
  float mask = smoothstep(shadow*.88, shadow*1.02, distance(gl_FragCoord.xy, uOrigin));
  vec2 q = abs(gl_PointCoord*2.0-1.0);
  float d = dot(q,q);
  float glow = exp(-d*4.5)*(1.0-smoothstep(.52,1.0,d));
  float cross = exp(-min(q.x,q.y)*26.0 - max(q.x,q.y)*3.5) * style*.35;
  frag = vec4(color * (glow + cross) * power * mix(1.0,mask,behind), 1.0);
}
`;

const quadVertex = `#version 300 es
precision highp float;
out vec2 uv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  uv = p;
  gl_Position = vec4(p*2.0-1.0,0.0,1.0);
}
`;

const blurFragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D uImage;
uniform vec2 uStep;
out vec4 frag;
void main() {
  vec3 c = texture(uImage,uv).rgb*.227027;
  c += (texture(uImage,uv+uStep*1.384615).rgb + texture(uImage,uv-uStep*1.384615).rgb)*.316216;
  c += (texture(uImage,uv+uStep*3.230769).rgb + texture(uImage,uv-uStep*3.230769).rgb)*.070270;
  frag = vec4(c,1.0);
}
`;

const compositeFragment = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D uImage, uGlow;
uniform vec2 uCenter, uResolution;
uniform vec4 uWeights;
uniform float uTime, uWave, uZoom, uEnergy;
out vec4 frag;
float hash(vec2 p) { return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float stars(vec2 p, float density, float threshold) {
  vec2 cell = floor(p*density);
  vec2 origin = vec2(hash(cell+1.4),hash(cell+5.4))*.76+.12;
  float seed = hash(cell);
  vec2 d = abs(fract(p*density)-origin);
  return exp(-dot(d,d)*(160.0+270.0*seed)) * step(threshold,seed)
    * (.79+.21*sin(seed*100.0+uTime*(.3+seed)));
}
void main() {
  float aspect = uResolution.x/uResolution.y;
  vec2 screen = uv*2.0-1.0;
  vec2 p = (screen-uCenter)*vec2(aspect,1.0);
  vec2 bg = screen*vec2(aspect,1.0);
  float r = length(p);
  float a = atan(p.y,p.x);
  vec3 tint = vec3(.33,.16,.72)*uWeights.x + vec3(.09,.36,.77)*uWeights.y
    + vec3(.09,.53,.43)*uWeights.z + vec3(.32,.39,.66)*uWeights.w;
  float cloud = exp(-dot(p*vec2(.66,1.19),p*vec2(.66,1.19))*2.5);
  float dust = exp(-abs(p.y+.23*p.x+.14*sin(2.0*p.x))*10.0)*exp(-r*r*.75);
  vec3 sky = vec3(.025,.028,.061) + tint*(.12*cloud + .065*dust);
  float field = stars(bg+.013,88.0,.885)*.46 + stars(bg+.39,48.0,.969)*.78;
  float inside = 1.0-smoothstep(.221,.239,r/max(.01,uZoom));
  sky += field*vec3(.66,.74,1.0)*(1.0-inside*uWeights.x);
  sky *= 1.0-inside*.94*uWeights.x;
  float d = r/max(.01,uZoom) - (.235 + .006*sin(a*2.0));
  float ring = exp(-pow(abs(d)*143.0,2.0))*.77 + exp(-abs(d)*34.0)*.34 + exp(-abs(d)*11.5)*.09;
  float arc = .44 + .56*pow(.5+.5*sin(a+.72),1.6);
  vec3 ringColor = mix(vec3(.63,.37,1.0),vec3(1.0,.79,.48),arc);
  vec3 light = texture(uImage,uv).rgb*1.23 + texture(uGlow,uv).rgb*1.64;
  light += ringColor * ring * arc * uWeights.x;
  light += vec3(1.,.68,.37)*exp(-r*13.0/uZoom)*uWeights.y;
  float waveDist = abs(r-uWave*.92*uZoom);
  light += tint * exp(-waveDist*53.0) * exp(-uWave*2.6) * smoothstep(.02,.22,uWave) * .63;
  vec3 result = sky + (1.0-exp(-light*uEnergy))*.98;
  result *= .94-.27*smoothstep(.48,1.92,length(bg));
  result += (hash(gl_FragCoord.xy)-.5)*.013;
  frag = vec4(clamp(result,0.0,1.0),1.0);
}
`;

function compileShader(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
  const message = gl.getShaderInfoLog(shader);
  gl.deleteShader(shader);
  throw new Error(message);
}

function createProgram(gl, vertex, fragment, names) {
  const program = gl.createProgram();
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertex);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragment);
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const uniforms = Object.fromEntries(names.map(name => [name, gl.getUniformLocation(program, name)]));
  return {program, uniforms};
}

function makeTarget(gl, width, height) {
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const framebuffer = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Framebuffer unavailable');
  return {texture, framebuffer, width, height};
}

function createRenderer(gl) {
  const particle = createProgram(gl, particleVertex, particleFragment,
    ['uWeights', 'uTime', 'uWave', 'uZoom', 'uPitch', 'uYaw', 'uHeight', 'uAspect', 'uCenter', 'uOrigin']);
  const blur = createProgram(gl, quadVertex, blurFragment, ['uImage', 'uStep']);
  const composite = createProgram(gl, quadVertex, compositeFragment,
    ['uImage', 'uGlow', 'uCenter', 'uResolution', 'uWeights', 'uTime', 'uWave', 'uZoom', 'uEnergy']);
  const pointCount = matchMedia('(pointer: coarse)').matches ? 36000 : 76000;
  const seeds = new Float32Array(pointCount * 4);
  let seed = 182604;
  for (let index = 0; index < seeds.length; index++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    seeds[index] = seed / 4294967296;
  }
  const particles = gl.createVertexArray();
  const quad = gl.createVertexArray();
  gl.bindVertexArray(particles);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.clearColor(0, 0, 0, 1);

  let scene, bloomA, bloomB;
  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const density = Math.min(devicePixelRatio || 1, 1.6, 2048 / Math.max(width, height, 1));
    const w = Math.max(1, Math.round(width * density));
    const h = Math.max(1, Math.round(height * density));
    if (scene?.width === w && scene.height === h) return;
    canvas.width = w;
    canvas.height = h;
    for (const target of [scene, bloomA, bloomB]) {
      if (!target) continue;
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.framebuffer);
    }
    scene = makeTarget(gl, w, h);
    const bw = Math.max(1, w >> 2);
    const bh = Math.max(1, h >> 2);
    bloomA = makeTarget(gl, bw, bh);
    bloomB = makeTarget(gl, bw, bh);
  }

  function use(target, pass) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target?.framebuffer ?? null);
    gl.viewport(0, 0, target?.width ?? canvas.width, target?.height ?? canvas.height);
    gl.useProgram(pass.program);
    return pass.uniforms;
  }

  function bind(texture, unit) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  }

  function render() {
    resize();
    const mobile = canvas.clientWidth <= 740;
    const centerX = mobile ? 0 : .29;
    const centerY = mobile ? -.055 : .055;
    const aspect = canvas.width / canvas.height;
    const fitSolar = Math.min(.95, aspect * (mobile ? .81 : .55));
    const fitParticles = mobile ? Math.min(.84, aspect * 1.21) : Math.min(1.23, aspect * .73);
    const fitGalaxy = mobile ? Math.min(.77, aspect * .87) : Math.min(.98, aspect * .56);
    const scale = state.zoom * (state.weights[3]*fitSolar + state.weights[1]*fitGalaxy
      + (state.weights[0]+state.weights[2])*fitParticles);

    let u = use(scene, particle);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.bindVertexArray(particles);
    gl.uniform4fv(u.uWeights, state.weights);
    gl.uniform1f(u.uTime, state.time);
    gl.uniform1f(u.uWave, state.pulseAge);
    gl.uniform1f(u.uZoom, scale);
    gl.uniform1f(u.uPitch, state.pitch);
    gl.uniform1f(u.uYaw, state.yaw);
    gl.uniform1f(u.uHeight, canvas.height);
    gl.uniform1f(u.uAspect, aspect);
    gl.uniform2f(u.uCenter, centerX, centerY);
    gl.uniform2f(u.uOrigin, (centerX+1)*canvas.width/2, (centerY+1)*canvas.height/2);
    gl.drawArrays(gl.POINTS, 0, pointCount);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(quad);

    u = use(bloomA, blur);
    bind(scene.texture, 0);
    gl.uniform1i(u.uImage, 0);
    gl.uniform2f(u.uStep, 1.3 / bloomA.width, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    u = use(bloomB, blur);
    bind(bloomA.texture, 0);
    gl.uniform2f(u.uStep, 0, 1.3 / bloomA.height);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    u = use(null, composite);
    bind(scene.texture, 0);
    bind(bloomB.texture, 1);
    gl.uniform1i(u.uImage, 0);
    gl.uniform1i(u.uGlow, 1);
    gl.uniform2f(u.uResolution, canvas.width, canvas.height);
    gl.uniform2f(u.uCenter, centerX, centerY);
    gl.uniform4fv(u.uWeights, state.weights);
    gl.uniform1f(u.uTime, state.time);
    gl.uniform1f(u.uWave, state.pulseAge);
    gl.uniform1f(u.uZoom, scale);
    gl.uniform1f(u.uEnergy, Number(energy.value) / 100);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    drawSolar(centerX, centerY, scale);
  }
  return render;
}

function setMode(mode) {
  state.mode = mode;
  state.targetPitch = mode === 1 ? -.89 : -.47;
  document.documentElement.style.setProperty('--accent', accents[mode]);
  document.querySelector('#scene-name').textContent = sceneNames[mode];
  document.querySelector('#mode-en').textContent = modeLabels[mode];
  document.querySelector('#description').replaceChildren(descriptions[mode][0], document.createElement('br'), descriptions[mode][1]);
  modeButtons.forEach((button, index) => button.setAttribute('aria-pressed', index === mode));
}

function resetView() {
  state.targetPitch = state.mode === 1 ? -.89 : -.47;
  state.targetYaw = 0;
  state.targetZoom = 1;
}

function pulse() { state.pulseAge = 0; }

function setPaused(paused) {
  state.paused = paused;
  const label = paused ? '继续动画' : '暂停动画';
  pauseButton.setAttribute('aria-pressed', paused);
  pauseButton.setAttribute('aria-label', label);
  pauseButton.title = label + ' (P)';
  document.querySelector('#pause-icon').textContent = paused ? '▶' : 'Ⅱ';
}

const fullscreen = document.querySelector('#fullscreen');
async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch (error) {
    const notice = document.querySelector('#error');
    notice.textContent = '浏览器未能进入全屏。';
    notice.hidden = false;
    window.setTimeout(() => { notice.hidden = true; }, 2600);
  }
}

function bindControls() {
  modeButtons.forEach((button, index) => button.addEventListener('click', () => setMode(index)));
  pauseButton.addEventListener('click', () => setPaused(!state.paused));
  document.querySelector('#pulse').addEventListener('click', pulse);
  document.querySelector('#reset').addEventListener('click', resetView);
  energy.addEventListener('input', () => { document.querySelector('#energy-value').value = energy.value + '%'; });
  fullscreen.hidden = !document.fullscreenEnabled;
  fullscreen.addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => {
    const active = Boolean(document.fullscreenElement);
    fullscreen.setAttribute('aria-label', active ? '退出全屏' : '进入全屏');
    document.querySelector('#fullscreen-label').textContent = active ? '退出全屏' : '全屏';
  });
  document.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.target.closest?.('input')) return;
    if (event.key === ' ' && event.target.closest?.('button')) return;
    switch (event.key.toLowerCase()) {
      case '1': case '2': case '3': case '4': setMode(Number(event.key)-1); break;
      case ' ': if (!event.repeat) pulse(); break;
      case 'p': if (!event.repeat) setPaused(!state.paused); break;
      case 'r': resetView(); break;
      case 'f': if (document.fullscreenEnabled) toggleFullscreen(); break;
      case 'arrowleft': state.targetYaw -= .16; break;
      case 'arrowright': state.targetYaw += .16; break;
      case 'arrowup': state.targetPitch = clamp(state.targetPitch+.11,-1.48,1.48); break;
      case 'arrowdown': state.targetPitch = clamp(state.targetPitch-.11,-1.48,1.48); break;
      case '+': case '=': state.targetZoom = clamp(state.targetZoom*1.13,.60,2.03); break;
      case '-': state.targetZoom = clamp(state.targetZoom/1.13,.60,2.03); break;
      default: return;
    }
    event.preventDefault();
  });
}

function bindCamera() {
  const pointers = new Map();
  const distance = () => {
    const [a, b] = pointers.values();
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  let travelled = 0;
  let pinched = false;
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    if (!pointers.size) { travelled = 0; pinched = false; }
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    pinched ||= pointers.size === 2;
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const oldDistance = pointers.size === 2 ? distance() : 0;
    const dx = event.clientX - previous.x;
    const dy = event.clientY - previous.y;
    pointers.set(event.pointerId, {x: event.clientX, y: event.clientY});
    if (pointers.size === 2) {
      if (oldDistance >= 2) state.targetZoom = clamp(state.targetZoom*distance()/oldDistance,.60,2.03);
      return;
    }
    travelled += Math.hypot(dx, dy);
    state.targetYaw += dx*.009;
    state.targetPitch = clamp(state.targetPitch + dy*.006, -1.48, 1.48);
  });
  canvas.addEventListener('pointerup', event => {
    if (!pointers.delete(event.pointerId)) return;
    if (!pointers.size && !pinched && travelled < 5) pulse();
  });
  for (const name of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(name, event => { pointers.delete(event.pointerId); });
  }
  canvas.addEventListener('wheel', event => {
    event.preventDefault();
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? canvas.clientHeight : 1;
    state.targetZoom = clamp(state.targetZoom * Math.exp(-event.deltaY * scale * .0011), .60, 2.03);
  }, {passive: false});
}

function start() {
  const gl = canvas.getContext('webgl2', {alpha: false, antialias: false, depth: false, powerPreference: 'high-performance'});
  if (!gl) throw new Error('WebGL 2 unavailable');
  const render = createRenderer(gl);
  bindCamera();
  setupHands();
  bindControls();
  setMode(1);
  setPaused(state.paused);
  let last = 0;
  let frame;
  function animate(now) {
    const dt = last ? Math.min((now-last)*.001,.05) : 0;
    last = now;
    if (!state.paused) state.time += dt;
    state.pulseAge = Math.min(5, state.pulseAge + dt);
    const speed = 1-Math.exp(-dt*9);
    state.yaw += (state.targetYaw-state.yaw)*speed;
    state.pitch += (state.targetPitch-state.pitch)*speed;
    state.zoom += (state.targetZoom-state.zoom)*speed;
    const morph = state.paused ? 1 : 1-Math.exp(-dt*3.4);
    for (let i = 0; i < state.weights.length; i++) {
      state.weights[i] += (Number(state.mode === i)-state.weights[i])*morph;
    }
    render();
    frame = requestAnimationFrame(animate);
  }
  canvas.addEventListener('webglcontextlost', () => {
    cancelAnimationFrame(frame);
    showError(new Error('WebGL context lost'));
  });
  animate(performance.now());
}

function showError(error) {
  console.error(error);
  const notice = document.querySelector('#error');
  notice.textContent = '无法启动 WebGL 2。请开启浏览器硬件加速并刷新页面。';
  notice.hidden = false;
  document.querySelector('.console').hidden = true;
  document.querySelector('#pulse').hidden = true;
}

try { start(); } catch (error) { showError(error); }
