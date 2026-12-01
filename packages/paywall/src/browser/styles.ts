// Kite's checkout (the server's /pay page) and usekite.tech, in plain CSS.
export const styles = (assets: string) => `
@font-face {
  font-family: "DM Sans";
  src: url("${assets}fonts/dm-sans-latin-wght-normal.woff2") format("woff2");
  font-weight: 100 1000;
  font-display: swap;
}
@font-face {
  font-family: "Bricolage Grotesque";
  src: url("${assets}fonts/bricolage-grotesque-latin-wght-normal.woff2") format("woff2");
  font-weight: 200 800;
  font-display: swap;
}
:root {
  --fallback: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --sans: "DM Sans", var(--fallback);
  --display: "Bricolage Grotesque", var(--fallback);
  --page: #f5f5f5;
  --surface: #ffffff;
  --ink: #111111;
  --muted: #8a8a8a;
  --line: #ececec;
  --soft: #f4f4f4;
  --kite: #fcc101;
  --danger: #ef4444;
  color-scheme: light;
}
* { box-sizing: border-box; }
html, body { margin: 0; min-height: 100%; }
body {
  background: var(--page);
  color: var(--ink);
  font: 16px/1.5 var(--sans);
  -webkit-font-smoothing: antialiased;
}
h1, h2, button { font-family: var(--display); margin: 0; }
button { color: inherit; cursor: pointer; }
button:disabled { cursor: not-allowed; }
a { color: inherit; }
img { display: block; }

.kp { min-height: 100vh; display: flex; flex-direction: column; }
.testnet {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  height: 36px; padding: 0 16px; background: var(--ink); color: rgb(255 255 255 / 0.8); font-size: 13px;
}
.testnet .dot { width: 6px; height: 6px; border-radius: 999px; background: var(--kite); }

.center {
  flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 20px; padding: 24px 12px;
}
.sheet {
  width: 100%; max-width: 480px; display: flex; flex-direction: column;
  background: var(--surface); border: 1px solid var(--line); border-radius: 28px; padding: 32px 20px;
}
@media (min-width: 640px) {
  .sheet { min-height: 520px; padding: 40px 32px; }
}

.powered { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--muted); text-decoration: none; }
.powered:hover { color: var(--ink); }
.powered strong { display: flex; align-items: center; gap: 4px; color: rgb(17 17 17 / 0.7); font-weight: 600; }
.powered svg { width: 16px; height: 16px; }

.merchant { display: flex; align-items: center; gap: 8px; font-family: var(--display); font-size: 15px; font-weight: 600; }
.merchant img { width: 28px; height: 28px; border-radius: 9px; object-fit: cover; }
.monogram {
  display: flex; align-items: center; justify-content: center; flex: none;
  width: 28px; height: 28px; border-radius: 999px; background: var(--ink); color: #fff;
  font-family: var(--display); font-size: 12px; font-weight: 600;
}
.price {
  margin-top: 24px; font-size: 56px; line-height: 1; font-weight: 600; letter-spacing: -0.035em;
  font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
}
.description { margin: 12px 0 0; font-size: 15px; line-height: 1.45; color: var(--muted); overflow-wrap: anywhere; }
.divider { margin: 28px 0 24px; border: none; border-top: 1px solid var(--line); }
.question { font-size: 17px; font-weight: 600; letter-spacing: -0.02em; }
.search {
  display: flex; align-items: center; gap: 10px; margin-top: 14px; height: 44px; padding: 0 14px;
  border: 1px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--muted);
}
.search:focus-within { border-color: var(--ink); color: var(--ink); }
.search svg { width: 16px; height: 16px; flex: none; }
.search-input {
  flex: 1; min-width: 0; height: 100%; border: none; outline: none; background: none;
  color: var(--ink); font: 15px var(--sans);
}
.search-input::-webkit-search-cancel-button { cursor: pointer; }
.empty { margin: 12px 0 0; font-size: 14px; color: var(--muted); text-align: center; padding: 24px 0; }
[hidden] { display: none !important; }
.sheet-header { position: relative; display: flex; align-items: center; justify-content: center; min-height: 40px; }
.sheet-header h2 { font-size: 17px; font-weight: 600; letter-spacing: -0.025em; }
.back {
  position: absolute; left: 0; display: flex; align-items: center; justify-content: center;
  width: 40px; height: 40px; border: none; border-radius: 999px; background: none;
}
.back:hover { background: var(--soft); }
.back svg { width: 20px; height: 20px; }

.group { margin-top: 12px; border: 1px solid var(--line); border-radius: 16px; overflow: hidden; }
.option {
  display: flex; align-items: center; gap: 14px; width: 100%; padding: 14px 16px;
  border: none; border-top: 1px solid var(--line); background: none; text-align: left; font-family: var(--sans);
}
.option:first-child { border-top: none; }
.option:hover:enabled { background: rgb(244 244 244 / 0.7); }
.option:disabled > * { opacity: 0.5; }
.option .icon, .option .tile { width: 40px; height: 40px; flex: none; border-radius: 999px; object-fit: cover; }
.option .tile { display: flex; align-items: center; justify-content: center; background: var(--ink); color: #fff; }
.option .tile svg { width: 20px; height: 20px; }
.option .text { flex: 1; min-width: 0; }
.option .name { display: block; font-size: 15px; font-weight: 500; }
.option .sub { display: block; margin-top: 2px; font-size: 13px; line-height: 1.35; color: var(--muted); }
.option .end { width: 16px; height: 16px; flex: none; color: rgb(138 138 138 / 0.7); transition: transform 150ms; }
.option:hover:enabled .end { transform: translateX(2px); }

.rows { margin-top: 28px; border-bottom: 1px solid var(--line); }
.row { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 52px; padding: 10px 0; border-top: 1px solid var(--line); }
.row:first-child { border-top: none; }
.row .label { flex: none; font-size: 14px; color: var(--muted); }
.row .value { display: flex; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; font-size: 14px; font-weight: 500; overflow-wrap: anywhere; text-align: right; }
.row .value img { width: 20px; height: 20px; border-radius: 999px; }
.row .value .spin { color: var(--muted); }
.due { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; padding: 18px 0; border-top: 1px solid var(--line); }
.due .label { font-size: 14px; font-weight: 500; }
.due .amount { text-align: right; }
.due .amount strong { display: block; font: 600 28px/1.15 var(--display); letter-spacing: -0.025em; font-variant-numeric: tabular-nums; }
.due .amount span { font-size: 11px; color: var(--muted); }

.actions { margin-top: auto; padding-top: 32px; display: grid; gap: 8px; }
.primary {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px; width: 100%; height: 48px;
  border: none; border-radius: 999px; background: var(--ink); color: #fff; font-size: 15px; font-weight: 500;
}
.primary:hover:enabled { background: rgb(17 17 17 / 0.85); }
.primary:disabled { opacity: 0.5; }
.hint { margin: 12px 0 0; text-align: center; font-size: 13px; color: var(--muted); }

.error {
  display: flex; align-items: flex-start; gap: 8px; margin-top: 16px; padding: 12px 14px; border-radius: 12px;
  background: rgb(239 68 68 / 0.08); color: var(--danger); font-size: 13px; overflow-wrap: anywhere;
}
.error svg { width: 16px; height: 16px; flex: none; margin-top: 1px; }

.spin { width: 16px; height: 16px; animation: spin 800ms linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 1ms !important; } }
`;
