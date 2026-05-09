const fs = require('fs');
let html = fs.readFileSync('index.html', 'utf8');

// 1. Hide the tabs so Teacher Mode is not accessible from inside a course
html = html.replace(
  '<div class="tabs">',
  '<div class="tabs" style="display:none">'
);

// 2. Hide "Class" pill when entering Teacher Mode
html = html.replace(
  "S.course = S.courses[0] || '';\n  $('login-course-pill').textContent = '🔐 Teacher Mode';",
  "S.course = S.courses[0] || '';\n  $('login-course-pill').textContent = '🔐 Teacher Mode';\n  $('student-name-select').parentElement.style.display = 'none';"
);

// 3. Make buttons and variables super gamified
html = html.replace(
  ':root{',
  `:root{
  --bg: #0b0914;
  --bg2: #161224;
  --surf: rgba(26, 20, 42, 0.85);
  --surf2: rgba(35, 25, 60, 0.7);
  --border: #5628b4;
  --cyan: #00f0ff;
  --cyan2: #00b3ff;
  --purple: #b026ff;
  --amber: #ffbb00;
  --red: #ff2a55;
  --green: #00f576;
  --text: #f0f0f0;
  --muted: #8e7cae;
  --r: 16px;
  --r-sm: 8px;
  --shadow: 0 8px 32px rgba(176, 38, 255, 0.25);
  --trans: 0.25s cubic-bezier(0.4,0,0.2,1);
`
);

// We need to strip out the old :root vars up to }
html = html.replace(/--bg[\s\S]*?--trans[\s\S]*?\n\}/, '}');

// Add retro scanlines style to body and 3D buttons
const newStyles = `
/* Gamified Additions */
body {
  background: radial-gradient(circle at center, var(--bg2) 0%, var(--bg) 100%) !important;
}
body::after {
  content:'';
  position:fixed;inset:0;
  background-image:
    linear-gradient(rgba(176,38,255,0.15) 1px,transparent 1px),
    linear-gradient(90deg,rgba(176,38,255,0.15) 1px,transparent 1px);
  background-size:60px 60px;
  transform: perspective(600px) rotateX(60deg) scale(2.5) translateY(-50px);
  animation: bgScroll 8s linear infinite;
  pointer-events:none;z-index:-1;
}
@keyframes bgScroll {
  from { background-position: 0 0; }
  to { background-position: 0 60px; }
}
.btn {
  font-family: 'Syne', sans-serif !important;
  text-transform: uppercase;
  letter-spacing: 2px !important;
  border-radius: 4px !important;
  border: 2px solid var(--cyan) !important;
  background: linear-gradient(90deg, var(--surf2), var(--bg2)) !important;
  color: var(--cyan) !important;
  box-shadow: 0 4px 0 var(--cyan), 0 8px 20px rgba(0, 240, 255, 0.25) !important;
  position: relative;
  overflow: hidden;
}
.btn:hover:not(:disabled) {
  transform: translateY(2px) !important;
  box-shadow: 0 2px 0 var(--cyan), 0 4px 10px rgba(0, 240, 255, 0.4) !important;
  background: var(--cyan) !important;
  color: #000 !important;
}
.btn:active:not(:disabled) {
  transform: translateY(4px) !important;
  box-shadow: none !important;
}
.card {
  border: 2px solid var(--border) !important;
  box-shadow: 0 0 20px rgba(176, 38, 255, 0.2), inset 0 0 15px rgba(176, 38, 255, 0.1) !important;
}
.course-card {
  border: 2px solid var(--border) !important;
}
.course-card:hover {
  background: rgba(176, 38, 255, 0.15) !important;
  border-color: var(--purple) !important;
  box-shadow: 0 0 30px rgba(176, 38, 255, 0.4) !important;
  transform: scale(1.05) translateY(-5px) !important;
}
.course-icon { font-size: 3rem !important; filter: drop-shadow(0 0 10px var(--cyan)); }
.section-title { text-transform: uppercase; text-shadow: 0 0 10px var(--cyan); }
.accent { color: var(--cyan); text-shadow: 0 0 15px var(--cyan); padding: 0 4px; }
.hero .title { text-transform: uppercase; text-shadow: 0 0 25px rgba(0,240,255,0.7); }
.hero .badge { border-color: var(--purple) !important; color: var(--purple) !important; box-shadow: 0 0 10px rgba(176,38,255,0.3); }

/* Override btn-purple */
.btn-purple {
  border-color: var(--purple) !important;
  color: #fff !important;
  box-shadow: 0 4px 0 var(--purple), 0 8px 20px rgba(176, 38, 255, 0.4) !important;
}
.btn-purple:hover:not(:disabled) {
  background: var(--purple) !important;
  color: #fff !important;
  box-shadow: 0 2px 0 var(--purple) !important;
}
.pin-digit {
  border-color: var(--border) !important;
  box-shadow: inset 0 0 10px rgba(176,38,255,0.2) !important;
}
.pin-digit:focus {
  border-color: var(--cyan) !important;
  box-shadow: 0 0 15px var(--cyan) !important;
}
.grade-badge {
  box-shadow: 0 0 50px rgba(0, 240, 255, 0.6) !important;
  border: 2px solid var(--cyan);
}
`;
html = html.replace('/* ── Layout ───────────────────────────────────────────────── */', newStyles + '\n/* ── Layout ───────────────────────────────────────────────── */');

// Remove old body::before and body::after blocks to prevent conflicts
html = html.replace(/body::before\{[^}]+\}/g, '');
html = html.replace(/body::after\{[^}]+\}/g, '');

fs.writeFileSync('index.html', html);
console.log('Update complete');
