'use strict';

const solarCanvas = document.querySelector('#solar');
const solar = solarCanvas.getContext('2d');
// Compress orbital distances and enlarge planets for a readable scale.
const planets = [
  ['水星', .45, .027, '#bcae99', 3.5],
  ['金星', .67, .044, '#efb977', 1.7],
  ['地球', .91, .054, '#488fff', 5.8],
  ['火星', 1.14, .037, '#ed7040', 2.56],
  ['木星', 1.60, .133, '#e9bd93', .43],
  ['土星', 2.00, .106, '#f4d696', 3.98],
  ['天王星', 2.37, .068, '#95f4ed', 5.32],
  ['海王星', 2.78, .065, '#527cff', 2.88],
];

function paintBody(body, scale) {
  const {x, y, depth, planet} = body;
  const [name, orbit, size, color] = planet;
  const radius = size * scale * depth;
  const sun = !orbit;
  solar.save();
  solar.translate(x, y);
  const haloRadius = radius * (sun ? 3.9 : 1.65);
  const glow = solar.createRadialGradient(0, 0, 0, 0, 0, haloRadius);
  glow.addColorStop(0, color);
  glow.addColorStop(.31, color + (sun ? '8b' : '36'));
  glow.addColorStop(1, color + '00');
  solar.fillStyle = glow;
  solar.fillRect(-haloRadius, -haloRadius, haloRadius*2, haloRadius*2);

  function ring(start) {
    solar.save();
    solar.rotate(-.38);
    for (let i = 0; i < 12; i++) {
      const r = radius * (1.28 + i*.055);
      solar.strokeStyle = i === 6 ? '#372e2455' : '#ffe5a89c';
      solar.lineWidth = radius*.047;
      solar.beginPath();
      solar.ellipse(0, 0, r, r*.31, 0, start, start + Math.PI);
      solar.stroke();
    }
    solar.restore();
  }
  if (name === '土星') ring(Math.PI);
  solar.save();
  solar.beginPath();
  solar.arc(0, 0, radius, 0, Math.PI*2);
  solar.clip();
  solar.fillStyle = color;
  solar.fill();
  solar.rotate(-.22);
  if (name === '木星' || name === '土星') {
    for (let i = -10; i < 10; i++) {
      solar.fillStyle = i % 3 ? '#fff7db64' : '#863e237a';
      solar.fillRect(-radius, radius*i/10, radius*2, radius*.087);
    }
    if (name === '木星') {
      solar.beginPath();
      solar.ellipse(radius*.3,radius*.23,radius*.21,radius*.105,0,0,Math.PI*2);
      solar.fillStyle = '#ae5936';
      solar.fill();
    }
  }
  if (name === '地球' || sun) {
    for (let i = 0; i < (sun ? 620 : 56); i++) {
      const a = i*2.4 + state.time*.05;
      const r = radius * Math.sqrt((i*.75487)%1);
      solar.fillStyle = sun ? '#fff7b134' : (i%3 ? '#86bf82bc' : '#ffffffa6');
      solar.fillRect(Math.cos(a)*r, Math.sin(a)*r, radius*(sun ? .072 : .22), radius*.095);
    }
  }
  solar.rotate(.22);
  const angle = Math.atan2(y,x);
  const shade = solar.createRadialGradient(-radius*.48*Math.cos(angle), -radius*.48*Math.sin(angle), 0, 0, 0, radius);
  shade.addColorStop(0, sun ? '#fffcd8ec' : '#ffffff86');
  shade.addColorStop(.49, sun ? '#ffdb7266' : '#00000000');
  shade.addColorStop(.92, sun ? '#ff6505be' : '#01031ae3');
  shade.addColorStop(1, sun ? '#fffccc' : color+'a1');
  solar.fillStyle = shade;
  solar.fillRect(-radius,-radius,2*radius,2*radius);
  solar.restore();
  if (name === '土星') ring(0);
  if (!sun) {
    solar.fillStyle = '#d7e5ff';
    solar.textAlign = 'center';
    solar.font = '11px system-ui';
    solar.shadowColor = '#000';
    solar.shadowBlur = 4;
    solar.fillText(name, 0, radius+16);
  }
  solar.restore();
}

function drawSolar(cx, cy, zoom) {
  const opacity = state.weights[3];
  solarCanvas.hidden = opacity < .01;
  if (solarCanvas.hidden) return;
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  if (solarCanvas.width !== canvas.width || solarCanvas.height !== canvas.height) {
    solarCanvas.width = canvas.width;
    solarCanvas.height = canvas.height;
  }
  solar.setTransform(canvas.width/width, 0, 0, canvas.height/height, 0, 0);
  solar.clearRect(0, 0, width, height);
  solar.translate((1+cx)*width/2, (1-cy)*height/2);
  solar.globalAlpha = opacity;
  solarCanvas.style.filter = 'brightness(' + energy.value + '%)';
  const scale = .397 * height/2 * zoom;
  function project(r, angle) {
    const z = r*Math.sin(angle);
    const depth = 6.65/(6.65-z*Math.cos(state.pitch));
    return {x: r*Math.cos(angle)*scale*depth, y: z*Math.sin(state.pitch)*scale*depth, depth};
  }
  const bodies = [{...project(0,0), planet:['太阳',0,.218,'#ff992b']}];
  for (const planet of planets) {
    const [,r,,,phase] = planet;
    solar.beginPath();
    for (let i = 0; i <= 180; i++) {
      const point = project(r, i*Math.PI/90);
      solar.lineTo(point.x, point.y);
    }
    const wave = Math.exp(-Math.pow((r-state.pulseAge*2.35)*5,2));
    solar.strokeStyle = 'rgba(163,205,255,' + (.27 + wave*.65) + ')';
    solar.lineWidth = .85 + wave*1.5;
    solar.stroke();
    bodies.push({...project(r, phase+state.yaw+state.time*.16/r**1.5), planet});
  }
  bodies.sort((a,b) => a.depth-b.depth);
  for (const body of bodies) paintBody(body, scale);
}
