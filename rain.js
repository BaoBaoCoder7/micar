'use strict';

const canvas = document.querySelector('canvas');
const ctx = canvas.getContext('2d');
const places = [...document.querySelectorAll('#places img')];
const skills = [...document.querySelectorAll('.skills button')];
const density = document.querySelector('input');
const colors = skills.map(button => button.style.getPropertyValue('--c'));
const names = ['灯影长街','云海孤峰','竹隐古寺'];
const random = (a,b) => a + Math.random()*(b-a);
const clamp = value => Math.max(0,Math.min(1,value));
const tau = Math.PI*2;
let width, height, scene = 0, mode = 0, alternate = false;
let rain = [], ripples = [], strikes = [], particles = [];
let audio, noise, volume, ambience;
let sound = true;

function changeScene(delta) {
  scene = (scene+delta+places.length)%places.length;
  places.forEach((img,i) => img.classList.toggle('active',i===scene));
  document.querySelector('strong').textContent = names[scene];
  ripples = [];
}
function select(index) {
  mode = index;
  skills.forEach((button,i) => button.setAttribute('aria-pressed',i===mode));
}
skills.forEach((button,i) => button.onclick = () => select(i));
document.querySelector('#prev').onclick = () => changeScene(-1);
document.querySelector('#next').onclick = () => changeScene(1);

function noiseSource(frequency, type) {
  const source = audio.createBufferSource();
  source.buffer = noise;
  source.loop = true;
  const filter = audio.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  const gain = audio.createGain();
  source.connect(filter).connect(gain).connect(volume);
  source.start();
  return {source,filter,gain:gain.gain};
}
function startMusic() {
  // Eight bars of plucked strings. Wrap decays across the loop boundary.
  const melody = [
    [62,0,69,0,74,76,78,0], [76,0,74,0,69,0,66,0],
    [64,0,66,69,71,0,74,0], [69,0,0,66,64,0,0,0],
    [71,0,74,0,78,0,81,0], [78,76,74,0,71,0,69,0],
    [66,0,69,71,74,0,76,0], [69,0,66,64,62,0,0,0],
  ];
  const roots = [38,45,40,45,47,43,40,38];
  const rate = 24000;
  const step = rate * .375;
  const buffer = audio.createBuffer(1, melody.length * 8 * step, rate);
  const samples = buffer.getChannelData(0);
  function pluck(note, offset, level, duration) {
    const frequency = 440 * 2 ** ((note - 69) / 12);
    for (let i = 0; i < duration * rate; i++) {
      const time = i / rate;
      const phase = tau * frequency * time;
      const envelope = Math.min(1, time * 85) * Math.exp(-7 * time / duration);
      const tone = Math.sin(phase) + Math.exp(-4*time) *
        (.34*Math.sin(phase*2.002) + .14*Math.sin(phase*3.006));
      samples[(offset + i) % samples.length] += level * envelope * tone;
    }
  }
  melody.forEach((bar, index) => {
    const start = index * 8 * step;
    pluck(roots[index], start, .19, 5);
    pluck(roots[index]+7, start+3*step, .085, 3);
    bar.forEach((note, beat) => {
      if (note) pluck(note, start+beat*step, beat%2 ? .105 : .16, 2.8);
    });
  });
  const music = audio.createBufferSource();
  music.buffer = buffer;
  music.loop = true;
  music.connect(volume);
  music.start();
}

const soundButton = document.querySelector('#sound');
function enableSound() {
  if (!audio) {
    audio = new AudioContext();
    volume = audio.createGain();
    volume.gain.value = 0;
    volume.connect(audio.destination);
    noise = audio.createBuffer(1,audio.sampleRate*3,audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i=0;i<data.length;i++) data[i] = random(-1,1);
    ambience = noiseSource(1700,'lowpass');
    density.oninput();
    startMusic();
  }
  volume.gain.setTargetAtTime(.55,audio.currentTime,.04);
  if (audio.state !== 'running') audio.resume().catch(() => {});
}
soundButton.onclick = () => {
  sound = !sound;
  if (sound) enableSound();
  else volume.gain.setTargetAtTime(0,audio.currentTime,.04);
  soundButton.setAttribute('aria-pressed',sound);
  soundButton.setAttribute('aria-label',sound ? '关闭声音' : '开启声音');
};
function bladeSound() {
  if (!sound) return;
  const t = audio.currentTime;
  const whoosh = noiseSource(4800,'bandpass');
  whoosh.filter.frequency.exponentialRampToValueAtTime([240,85,420,1600][mode],t+.36);
  whoosh.gain.value = .001;
  whoosh.gain.linearRampToValueAtTime(.85,t+.06);
  whoosh.gain.exponentialRampToValueAtTime(.001,t+[.8,1.1,1.45,.45][mode]);
  whoosh.source.stop(t+1.5);
  const ring = audio.createOscillator();
  const gain = audio.createGain();
  ring.frequency.value = [820,150,380,1540][mode];
  gain.gain.value = .09;
  gain.gain.exponentialRampToValueAtTime(.001,t+.72);
  ring.connect(gain).connect(volume);
  ring.start();
  ring.stop(t+.75);
}

function recycle(drop, fill=false) {
  drop.z = random(.15,1);
  drop.x = random(-15,width+90);
  if (!fill && Math.random()<[.08,.21,.05][scene]) {
    drop.x = scene===2 ? -4 : width+4;
    drop.y = random(0,height*.7);
  } else {
    drop.y = fill ? random(-60,height) : random(-90,-10);
  }
  drop.floor = height*random([.61,.76,.68][scene],1.14);
  drop.speed = (320+drop.z*680)*Math.min(1.2,height/700+.24);
  drop.vx = drop.vy = drop.ice = 0;
  drop.hit = null;
  return drop;
}
density.oninput = () => {
  const count = Math.round((.00028+Number(density.value)*.000012)*width*height);
  while (rain.length<count) rain.push(recycle({},true));
  rain.length = count;
  if (ambience) ambience.gain.setTargetAtTime(.06+density.value*.002,audio.currentTime,.1);
};
function resize() {
  width = innerWidth;
  height = innerHeight;
  const ratio = Math.min(1.65,devicePixelRatio,2300/Math.max(width,height));
  canvas.width = Math.round(width*ratio);
  canvas.height = Math.round(height*ratio);
  ctx.setTransform(ratio,0,0,ratio,0,0);
  rain = [];
  density.oninput();
}
resize();
window.addEventListener('resize',resize);
enableSound();
// Some browsers only allow playback after a trusted input event.
for (const event of ['pointerdown','pointerup','keydown','click']) {
  document.addEventListener(event, e => {
    if (sound && audio.state !== 'running' && !soundButton.contains(e.target)) enableSound();
  }, true);
}

function line(x,y,x2,y2,color,size) {
  ctx.beginPath();
  ctx.moveTo(x,y);
  ctx.lineTo(x2,y2);
  ctx.lineWidth = size;
  ctx.strokeStyle = color;
  ctx.stroke();
}
function mist(x,y,r,color) {
  const gradient = ctx.createRadialGradient(x,y,0,x,y,r);
  gradient.addColorStop(0,color);
  gradient.addColorStop(1,color.slice(0,7)+'00');
  ctx.fillStyle = gradient;
  ctx.fillRect(x-r,y-r,r*2,r*2);
}
function emit(x,y,kind,count) {
  for (let i=0;i<count && particles.length<1600;i++) {
    const life = kind==='steam' ? random(.55,1.25) : random(.23,.72);
    particles.push({x,y,kind,life,age:0,vx:random(-220,220),vy:random(-280,65),size:random(.6,1.9)});
  }
}
function drawDebris(dt) {
  for (const p of particles) {
    p.age += dt;
    const k = clamp(p.age/p.life);
    ctx.globalAlpha = 1-k;
    if (p.kind==='steam') {
      p.x += (p.vx*.18+22*Math.sin(p.age*8))*dt;
      p.y -= dt*(75+p.size*35);
      mist(p.x,p.y,(9+37*k)*p.size,'#e6f5ff55');
    } else {
      p.x += dt*p.vx;
      p.y += dt*p.vy;
      p.vy += dt*(p.kind==='ember' ? -140 : 560);
      const color = {water:'#c3edff',ember:'#ffb33d',ice:'#b0f2ff',arc:'#dbcaff'}[p.kind];
      if (p.kind==='ice') {
        ctx.save();
        ctx.translate(p.x,p.y);
        ctx.rotate(p.age*p.vx*.06);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(-4,2);ctx.lineTo(0,-7);ctx.lineTo(3,4);ctx.fill();
        ctx.restore();
      } else line(p.x,p.y,p.x-p.vx*.022,p.y-p.vy*.022,color,p.size);
    }
  }
  particles = particles.filter(p=>p.age<p.life);
  ctx.globalAlpha = 1;
}

// Blade-local coordinates follow the same parabolic arc as the visible ribbon.
function arcY(s,x) {
  return s.length*.095*(4*x*x/(s.length*s.length)-1);
}
function hitRain(drop,s,dt) {
  const dx = drop.x-s.x, dy = drop.y-s.y;
  const x = dx*s.cos+dy*s.sin;
  const y = dy*s.cos-dx*s.sin-arcY(s,x);
  const u = x/s.length+.5;
  if (u<0 || u>Math.min(1,s.age/.26) || drop.ice>0) return;
  const distance = Math.abs(y);
  if (s.mode===2 && distance<210 && s.age<1.25) {
    const impulse = (1-distance/210)*(1-s.age/1.25)*dt*2800;
    drop.vx += impulse*(s.cos*.78-Math.sign(y)*s.sin);
    drop.vy += impulse*(Math.sign(y)*s.cos-.64);
  }
  if (drop.hit===s || s.age>.51 || distance>[42,72,30,64][s.mode]) return;
  drop.hit = s;
  emit(drop.x,drop.y,'water',2);
  if (s.mode===0) {
    emit(drop.x,drop.y,'steam',1);
    recycle(drop);
  } else if (s.mode===1) {
    if (s.links.length<36) s.links.push({x:drop.x,y:drop.y,u});
    emit(drop.x,drop.y,'arc',2);
    recycle(drop);
  } else if (s.mode===2) {
    drop.vx += s.cos*520;
    drop.vy -= 430;
  } else {
    drop.ice = random(.45,.94);
  }
}

function rainFrame(dt,time) {
  const wind = [-78,-210,38][scene]+Math.sin(time*1.43)*34;
  for (const d of rain) {
    if (d.ice>0) {
      d.ice -= dt;
      if (d.ice<=0) {
        emit(d.x,d.y,'ice',4);
        recycle(d);
      } else {
        ctx.globalAlpha = .9;
        for (let i=0;i<3;i++) {
          const a = i*Math.PI/3+d.x;
          line(d.x-5*Math.cos(a),d.y-5*Math.sin(a),d.x+5*Math.cos(a),d.y+5*Math.sin(a),'#bcefff',1.4);
        }
      }
      continue;
    }
    for (const s of strikes) hitRain(d,s,dt);
    const vx = wind*d.z+d.vx, vy = d.speed+d.vy;
    d.x += vx*dt;
    d.y += vy*dt;
    d.vx *= Math.exp(-dt*2);
    d.vy *= Math.exp(-dt*2);
    if (d.y>d.floor || d.x < -100 || d.x>width+115) {
      if (d.y>d.floor && d.floor<height && ripples.length<120) ripples.push({x:d.x,y:d.floor,age:0});
      recycle(d);
    }
    const exposure = .012+.019*d.z;
    ctx.globalAlpha = .07+.33*d.z*d.z;
    line(d.x,d.y,d.x-vx*exposure,d.y-vy*exposure,'#d1eaff',.38+d.z*.86);
  }
  for (const r of ripples) {
    r.age += dt;
    ctx.globalAlpha = .42*clamp(1-r.age/.48);
    ctx.beginPath();
    ctx.ellipse(r.x,r.y,1+r.age*42,.3+r.age*8,0,0,tau);
    ctx.strokeStyle = '#cee8ff';
    ctx.lineWidth = .85;
    ctx.stroke();
    if (r.age<.1) line(r.x,r.y,r.x+2,r.y-5,'#edffff',1.3);
  }
  ripples = ripples.filter(r=>r.age<.48);
  ctx.globalAlpha = 1;
}
function sword(s,head) {
  const x = s.length*(head-.5);
  const size = Math.min(1,s.length/540);
  ctx.save();
  ctx.translate(x,arcY(s,x));
  ctx.rotate(Math.atan(.76*x/s.length)-.13);
  ctx.scale(size,size);
  ctx.shadowBlur = 15;
  ctx.shadowColor = colors[s.mode];
  const metal = ctx.createLinearGradient(0,-9,0,8);
  metal.addColorStop(0,'#efffff');
  metal.addColorStop(.44,'#617693');
  metal.addColorStop(.52,'#cdeaff');
  metal.addColorStop(1,'#fff');
  ctx.fillStyle = metal;
  ctx.beginPath();
  ctx.moveTo(-172,-6);
  ctx.quadraticCurveTo(-55,-4,19,-19);
  ctx.quadraticCurveTo(8,5,-172,7);
  ctx.fill();
  ctx.shadowBlur = 0;
  line(-174,0,-240,0,'#171628',13);
  for (let i=0;i<8;i++) line(-182-i*7,-6,-188-i*7,6,'#d4a259',3);
  line(-174,-16,-174,16,'#ffda83',6);
  line(-241,-7,-241,7,'#efbb62',5);
  ctx.restore();
}

function bolt(x,y,endX,endY) {
  ctx.beginPath();
  ctx.moveTo(x,y);
  for (let j=1;j<10;j++) {
    ctx.lineTo(x+(endX-x)*j/10+random(-9,9),y+(endY-y)*j/10+random(-12,12));
  }
  ctx.lineTo(endX,endY);
  ctx.strokeStyle = '#866aff88';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = '#f5ecff';
  ctx.lineWidth = 1.7;
  ctx.stroke();
}
function drawStrike(s,dt) {
  const head = clamp(s.age/.26);
  const color = colors[s.mode];
  const strength = clamp(1-(s.age-.22)/.61);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = strength;
  if (s.mode===1 && s.age<.59) {
    if (s.age<.14) bolt(s.x-44,0,s.x,s.y);
    s.links.sort((a,b) => a.u-b.u);
    for (let i=1;i<s.links.length;i++) {
      const a = s.links[i], b = s.links[i-1];
      bolt(a.x,a.y,b.x,b.y);
    }
    mist(s.x,s.y,330,'#624fff65');
  }
  ctx.translate(s.x,s.y);
  ctx.rotate(s.angle);
  if (s.mode===2) {
    ctx.globalAlpha = clamp(1-s.age/1.27);
    for (let j=0;j<12;j++) {
      const angle = s.age*7+j*2.4;
      const r = s.length*(.14+.016*j+.23*s.age);
      ctx.beginPath();
      ctx.ellipse(0,(j-6)*10-36*s.age,r,r*.23,.15*Math.sin(j),angle,angle+3.8);
      ctx.strokeStyle = j%2 ? '#89ffd977' : '#cdfaffb0';
      ctx.lineWidth = 1+j%3;
      ctx.stroke();
    }
  }
  if (strength>0) {
    ctx.globalAlpha = strength;
    const tail = clamp((s.age-.21)/.65);
    for (let i=0;i<4;i++) {
      ctx.beginPath();
      for (let side of [1,-1]) {
        for (let j=0;j<=52;j++) {
          const t = side===1 ? j/52 : 1-j/52;
          const x = (tail+(head-tail)*t-.5)*s.length;
          const thickness = Math.sin(t*Math.PI)*[44,19,7,2.2][i];
          ctx.lineTo(x,arcY(s,x)+thickness*side);
        }
      }
      ctx.fillStyle = [color+'24',color+'70',color,'#ffffff'][i];
      ctx.fill();
    }
    for (let j=0;j<66;j++) {
      const t = (j+.5)/66;
      if (t>head || t<tail) continue;
      const x = (t-.5)*s.length, y = arcY(s,x);
      if (s.mode===0) {
        const phase = j*.68+s.age*16;
        const h = (55+26*Math.sin(phase)+18*Math.sin(j*2.7+s.age*9))*strength;
        const bend = 17*Math.sin(phase*.7);
        mist(x,y-h*.33,40,'#fe32042c');
        const flame = ctx.createLinearGradient(x,y,x,y-h);
        flame.addColorStop(0,'#ffbc49bd');
        flame.addColorStop(.35,'#ff520792');
        flame.addColorStop(1,'#ff240004');
        ctx.beginPath();
        ctx.moveTo(x-16,y);
        ctx.bezierCurveTo(x+bend-10,y-h*.36,x-24,y-h*.59,x+bend-21,y-h);
        ctx.bezierCurveTo(x-9,y-h*.54,x+bend+15,y-h*.4,x+15,y);
        ctx.fillStyle = flame;
        ctx.fill();
        if (Math.random()<dt*5) emit(s.x+x*s.cos-y*s.sin,s.y+x*s.sin+y*s.cos,'ember',1);
      } else if (s.mode===3 && j%3===0) {
        const length = 23+30*Math.sin(j*4);
        ctx.beginPath();
        ctx.moveTo(x-9,y);ctx.lineTo(x+13,y-length);ctx.lineTo(x+7,y);
        ctx.fillStyle = '#9ddfff9c';
        ctx.fill();
      }
    }
    mist((head-.5)*s.length,arcY(s,(head-.5)*s.length),80,color+'a0');
    if (s.age<.42) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = clamp((.42-s.age)/.16);
      sword(s,head);
    }
  }
  ctx.restore();
}
function slash(x,y,angle,length) {
  document.querySelector('#tip').style.opacity = 0;
  strikes.push({x,y,angle,length,cos:Math.cos(angle),sin:Math.sin(angle),mode,links:[],age:0});
  if (strikes.length>6) strikes.shift();
  bladeSound();
}
function clickSlash(x,y) {
  alternate = !alternate;
  const length = Math.min(830,width*.78,height*.95);
  const angle = alternate ? -.51 : .46;
  slash(x-Math.sin(angle)*length*.095,y+Math.cos(angle)*length*.095,angle,length);
}
let start;
canvas.onpointerdown = event => {
  if (!event.isPrimary || event.button!==0) return;
  start = {x:event.clientX,y:event.clientY};
  canvas.setPointerCapture(event.pointerId);
};
canvas.onpointercancel = () => {start = null;};
canvas.onpointerup = event => {
  if (!start || !event.isPrimary) return;
  const dx = event.clientX-start.x, dy = event.clientY-start.y;
  const length = Math.hypot(dx,dy);
  if (length<20) clickSlash(start.x,start.y);
  else slash(start.x+dx/2,start.y+dy/2,Math.atan2(dy,dx),Math.max(length,Math.min(width*.7,360)));
  start = null;
};
const hide = document.querySelector('#hide');
hide.onclick = () => {
  const hidden = document.body.classList.toggle('quiet');
  hide.setAttribute('aria-pressed',hidden);
  hide.setAttribute('aria-label',hidden ? '显示界面' : '隐藏界面');
};
const full = document.querySelector('#full');
full.hidden = !document.fullscreenEnabled;
full.onclick = async () => {
  if (document.fullscreenElement) await document.exitFullscreen();
  else await document.documentElement.requestFullscreen();
};
document.addEventListener('keydown',event => {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.target===density && event.key.startsWith('Arrow')) return;
  if (event.key===' ' && event.target.closest?.('button')) return;
  if (/^[1-4]$/.test(event.key)) select(Number(event.key)-1);
  else switch (event.key.toLowerCase()) {
    case 'arrowleft': changeScene(-1); break;
    case 'arrowright': changeScene(1); break;
    case ' ': clickSlash(width*.5,height*.5); break;
    case 'm': soundButton.click(); break;
    case 'h': hide.click(); break;
    case 'f': if (!full.hidden) full.click(); break;
    default: return;
  }
  event.preventDefault();
});
let previous = performance.now();
function frame(now) {
  const dt = Math.min(.04,(now-previous)/1000);
  previous = now;
  ctx.clearRect(0,0,width,height);
  for (const s of strikes) s.age += dt;
  strikes = strikes.filter(s=>s.age<(s.mode===2 ? 1.3 : .85));
  rainFrame(dt,now/1000);
  for (const s of strikes) drawStrike(s,dt);
  drawDebris(dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
