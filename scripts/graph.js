/* The graph and random link on the bookmarks page. Load after data.js and
   lists.js. Colours and sizes live in styles/bookmarks.css.

   Every bookmark is one dot. Its angle is its domain, A to Z clockwise from the
   top. Its distance is its place in the list: new links go in at the top of
   data.js, so the newest sit at the centre and the oldest at the rim. */

const SIZE = 30;          // width and height of the drawing, in its own units
const CENTRE = SIZE / 2;
const RIM = 12.8;         // length of the axes
const HUB = 1;            // gap left around the centre
const GAP = .68;          // closest two dots may sit
const DOT = .32;          // width of a dot
const GRIP = 3;           // how far from the cursor's middle a finger can grab it

const graph = document.getElementById('graph');
const pickedLink = document.getElementById('picked-link');
const rows = document.querySelectorAll('#bookmarks-list a');

const dots = bookmarks.map(({ url, title }, i) => ({
  url,
  title,
  host: new URL(url).hostname.replace(/^www\./, ''),
  age: i / bookmarks.length,
  row: rows[i],
}));

/* ---- Helpers ---- */

function svg(tag, attrs, parent, text = '') {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const key in attrs) node.setAttribute(key, attrs[key]);
  node.textContent = text;
  parent.append(node);
  return node;
}

// turn runs from 0 to 1, clockwise from the top
function polar(turn, radius) {
  const angle = turn * 2 * Math.PI;
  return [CENTRE + radius * Math.sin(angle), CENTRE - radius * Math.cos(angle)];
}

/* ---- Placing the dots ---- */

// Puts every dot at its angle and distance. Returns the turns used by each letter.
function placeDots() {
  const turnsByLetter = {};
  const byHost = [...dots].sort((a, b) => a.host < b.host ? -1 : a.host > b.host ? 1 : 0);
  byHost.forEach((dot, i) => {
    const turn = i / dots.length;
    [dot.x, dot.y] = polar(turn, HUB + (RIM - 1 - HUB) * Math.sqrt(dot.age));
    (turnsByLetter[dot.host[0].toUpperCase()] ||= []).push(turn);
  });
  return turnsByLetter;
}

// Moves two dots apart if they are too close. Returns whether it had to.
function separate(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const apart = Math.hypot(dx, dy);
  if (apart >= GAP - .01) return false;
  const push = (GAP - apart) / 2 / (apart || 1);
  a.x -= dx * push;
  a.y -= dy * push;
  b.x += dx * push;
  b.y += dy * push;
  return true;
}

function keepInside(dot) {
  const out = Math.hypot(dot.x - CENTRE, dot.y - CENTRE) / (RIM - .6);
  if (out <= 1) return;
  dot.x = CENTRE + (dot.x - CENTRE) / out;
  dot.y = CENTRE + (dot.y - CENTRE) / out;
}

// Links from one site share an angle and pile up, so this pushes crowded dots
// apart until each can be seen and aimed at.
function spreadDots() {
  for (let pass = 0, moved = true; moved && pass < 80; pass++) {
    moved = false;
    for (let i = 0; i < dots.length; i++) {
      for (let j = i + 1; j < dots.length; j++) {
        if (separate(dots[i], dots[j])) moved = true;
      }
    }
    dots.forEach(keepInside);
  }
}

const turnsByLetter = placeDots();
spreadDots();

/* ---- Drawing: later shapes sit on top ---- */

const plot = svg('svg', { viewBox: `0 0 ${SIZE} ${SIZE}` }, graph);

svg('path', { d: `M${CENTRE} ${CENTRE - RIM}V${CENTRE + RIM}M${CENTRE - RIM} ${CENTRE}H${CENTRE + RIM}` }, plot);

// Each dot is a real link, so the browser itself knows which ones have been
// opened and CSS can colour them with :visited.
for (const dot of dots) {
  const link = svg('a', { href: dot.url, tabindex: -1 }, plot);
  dot.mark = svg('rect', {
    x: dot.x - DOT / 2,
    y: dot.y - DOT / 2,
    width: DOT,
    height: DOT,
    style: `--age:${dot.age.toFixed(3)}`,
  }, link);
}

// Each letter sits in the middle of its slice. Slices too thin to fit one go unlabelled.
for (const [letter, turns] of Object.entries(turnsByLetter)) {
  if (turns.length / dots.length < .018) continue;
  const [x, y] = polar((turns[0] + turns.at(-1)) / 2, RIM + 1.2);
  svg('text', { x, y }, plot, letter);
}

const cursor = svg('g', { class: 'cursor' }, plot);
svg('path', { d: 'M-.8 -.8H.8V.8H-.8ZM0 -1.7V-.4M0 1.7V.4M-1.7 0H-.4M1.7 0H.4' }, cursor);
svg('circle', { r: GRIP }, cursor);   // invisible, so a finger has something to grab

/* ---- Picking a link ---- */

let picked = null;

function pick(dot) {
  picked?.row.classList.remove('picked');
  picked = dot;
  picked.row.classList.add('picked');
  for (const other of dots) {
    other.mark.classList.toggle('picked', other === dot);
    other.mark.classList.toggle('same-site', other !== dot && other.host === dot.host);
  }
  cursor.setAttribute('transform', `translate(${dot.x} ${dot.y})`);
  graph.href = pickedLink.href = dot.url;
  pickedLink.textContent = dot.title;
}

// Where the pointer is, in the drawing's own units
function pointAt(event) {
  const box = plot.getBoundingClientRect();
  return {
    x: (event.clientX - box.left) / box.width * SIZE,
    y: (event.clientY - box.top) / box.height * SIZE,
  };
}

function pickNearest({ x, y }) {
  const distance = dot => (dot.x - x) ** 2 + (dot.y - y) ** 2;
  const nearest = dots.reduce((best, dot) => distance(dot) < distance(best) ? dot : best);
  if (nearest !== picked) pick(nearest);
}

function pickRandom() {
  const others = dots.filter(dot => dot !== picked);
  pick(others[Math.floor(Math.random() * others.length)]);
}

// A mouse aims by hovering and opens by clicking. A finger cannot hover, so it
// taps a dot or drags the cursor to pick, and the link under the graph opens it.
let touched = false;
let grab = null;          // while a finger holds the cursor: its offset from the finger

graph.addEventListener('pointerdown', event => {
  touched = event.pointerType === 'touch';
  const point = pointAt(event);
  if (touched && cursor.contains(event.target)) {
    grab = { x: picked.x - point.x, y: picked.y - point.y, moved: false };
  } else {
    pickNearest(point);
  }
});
graph.addEventListener('pointermove', event => {
  const point = pointAt(event);
  if (event.pointerType !== 'touch') {
    pickNearest(point);
  } else if (grab) {
    const before = picked;
    pickNearest({ x: point.x + grab.x, y: point.y + grab.y });
    if (picked !== before) grab.moved = true;
  }
});
graph.addEventListener('pointerup', event => {
  if (grab && !grab.moved) pickNearest(pointAt(event));   // a tap, not a drag
  grab = null;
});
graph.addEventListener('pointercancel', () => { grab = null; });

// Stops the page scrolling while the cursor is dragged. Touches anywhere else
// on the graph still scroll.
cursor.addEventListener('touchstart', event => event.preventDefault(), { passive: false });

graph.addEventListener('click', event => {
  if (touched) event.preventDefault();
});

document.getElementById('random').addEventListener('click', pickRandom);

for (const dot of dots) {
  dot.row.addEventListener('pointerenter', () => pick(dot));
  dot.row.addEventListener('focus', () => pick(dot));
}

// Start on the newest link, without lighting up its row.
pick(dots[0]);
dots[0].row.classList.remove('picked');
