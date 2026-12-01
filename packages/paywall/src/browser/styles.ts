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
  --success: #16a34a;
  --pending: #8b5cf6;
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

.layout {
  flex: 1; width: 100%; max-width: 1152px; margin: 0 auto;
  display: flex; flex-direction: column; gap: 12px; padding: 12px;
}
.summary { display: flex; flex-direction: column; padding: 20px 12px 12px; }
.sheet {
  flex: 1; display: flex; flex-direction: column;
  background: var(--surface); border: 1px solid var(--line); border-radius: 28px; padding: 40px 20px;
}
.column { width: 100%; max-width: 420px; margin: 0 auto; flex: 1; display: flex; flex-direction: column; }
.footer-wide { display: none; margin-top: auto; padding-top: 48px; }
.footer-narrow { display: flex; justify-content: center; padding: 20px 0; }
@media (min-width: 640px) {
  .layout { padding: 16px; }
  .summary { padding: 32px 32px 12px; }
}
@media (min-width: 1024px) {
  .layout { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  .summary { padding: 64px 48px 32px; }
  .sheet { padding: 64px 48px 32px; }
  .footer-wide { display: block; }
  .footer-narrow { display: none; }
}

.merchant { display: flex; align-items: center; gap: 8px; font-family: var(--display); font-size: 15px; font-weight: 600; }
.merchant img { width: 32px; height: 32px; border-radius: 10px; object-fit: cover; }
.monogram {
  display: flex; align-items: center; justify-content: center; flex: none;
  width: 32px; height: 32px; border-radius: 999px; background: var(--ink); color: #fff;
  font-family: var(--display); font-size: 12px; font-weight: 600;
}
.order { margin-top: 32px; }
@media (min-width: 1024px) { .order { margin-top: 56px; } }
.order p { margin: 0; color: var(--muted); font-size: 15px; overflow-wrap: anywhere; }
.order h1 { margin-top: 4px; font-size: 48px; line-height: 1; font-weight: 600; letter-spacing: -0.025em; font-variant-numeric: tabular-nums; }
.total {
  display: flex; justify-content: space-between; margin-top: 24px; padding-top: 16px;
  border-top: 1px solid rgb(17 17 17 / 0.1); font-family: var(--display); font-weight: 500; font-variant-numeric: tabular-nums;
}

.powered { display: flex; align-items: center; gap: 4px; font-size: 12px; color: var(--muted); text-decoration: none; }
.powered:hover { color: var(--ink); }
.powered strong { display: flex; align-items: center; gap: 4px; color: rgb(17 17 17 / 0.7); font-weight: 600; }
.powered svg { width: 16px; height: 16px; }

.question { font-size: 24px; font-weight: 600; letter-spacing: -0.025em; }
.sheet-header { position: relative; display: flex; align-items: center; justify-content: center; min-height: 40px; }
.sheet-header h2 { font-size: 17px; font-weight: 600; letter-spacing: -0.025em; }
.back {
  position: absolute; left: 0; display: flex; align-items: center; justify-content: center;
  width: 40px; height: 40px; border: none; border-radius: 999px; background: none;
}
.back:hover { background: var(--soft); }
.back svg { width: 20px; height: 20px; }

.group { margin-top: 28px; border: 1px solid var(--line); border-radius: 16px; overflow: hidden; }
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
.option .name { display: flex; align-items: center; gap: 8px; font-size: 15px; font-weight: 500; }
.option .sub { display: block; margin-top: 2px; font-size: 13px; line-height: 1.35; color: var(--muted); }
.option .end { width: 16px; height: 16px; flex: none; color: rgb(138 138 138 / 0.7); }
.option:hover:enabled .end { transform: translateX(2px); }
.option .end, .option .end svg { transition: transform 150ms; }


.rows { margin-top: 28px; border-bottom: 1px solid var(--line); }
.row { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 52px; padding: 10px 0; border-top: 1px solid var(--line); }
.row:first-child { border-top: none; }
.row .label { flex: none; font-size: 14px; color: var(--muted); }
.row .value { display: flex; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; font-size: 14px; font-weight: 500; overflow-wrap: anywhere; text-align: right; }
.row .value img { width: 20px; height: 20px; border-radius: 999px; }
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
.primary.secondary { background: var(--soft); color: var(--ink); }
.primary.secondary:hover:enabled { background: var(--line); }
.primary:disabled { opacity: 0.5; }
.hint { margin: 12px 0 0; text-align: center; font-size: 13px; color: var(--muted); }

.error {
  display: flex; align-items: flex-start; gap: 8px; margin-top: 16px; padding: 12px 14px; border-radius: 12px;
  background: rgb(239 68 68 / 0.08); color: var(--danger); font-size: 13px; overflow-wrap: anywhere;
}
.error svg { width: 16px; height: 16px; flex: none; margin-top: 1px; }

.status { display: flex; flex-direction: column; align-items: center; padding: 40px 0; text-align: center; }
.status .ring {
  display: flex; align-items: center; justify-content: center; width: 72px; height: 72px; border-radius: 999px;
  background: rgb(22 163 74 / 0.1); color: var(--success); animation: pop-in 360ms cubic-bezier(0.2, 0.9, 0.3, 1.3);
}
.status .ring svg { width: 40px; height: 40px; }
.status h2 { margin-top: 24px; font-size: 24px; font-weight: 600; letter-spacing: -0.025em; }
.status p { max-width: 320px; margin: 8px 0 0; font-size: 14px; color: var(--muted); }
.content {
  margin-top: 8px; padding: 14px; max-height: 50vh; overflow: auto; border: 1px solid var(--line); border-radius: 16px;
  white-space: pre-wrap; overflow-wrap: anywhere; font: 13px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace;
}
.content img { max-width: 100%; }

.spin { width: 16px; height: 16px; animation: spin 800ms linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@keyframes pop-in { from { opacity: 0; transform: scale(0.6); } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 1ms !important; } }
`;
