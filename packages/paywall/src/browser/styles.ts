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
.powered strong { display: flex; align-items: center; gap: 3px; color: rgb(17 17 17 / 0.7); font-weight: 600; }
.powered svg { width: 17px; height: 17px; display: block; }

.title { font-size: 28px; line-height: 1.15; font-weight: 600; letter-spacing: -0.025em; }
.description { margin: 8px 0 0; font-size: 15px; line-height: 1.45; color: var(--muted); overflow-wrap: anywhere; }
.divider { margin: 28px 0 24px; border: none; border-top: 1px solid var(--line); }
.question { font-size: 17px; font-weight: 600; letter-spacing: -0.02em; }
.search-row { display: flex; gap: 8px; margin-top: 14px; }
.search {
  flex: 1; min-width: 0; display: flex; align-items: center; gap: 10px; height: 44px; padding: 0 14px;
  border: 1px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--muted);
}
.search:focus-within { border-color: var(--ink); color: var(--ink); }
.search > span { display: flex; flex: none; }
.search svg { width: 16px; height: 16px; }
.search-input {
  flex: 1; min-width: 0; height: 100%; border: none; outline: none; background: none;
  color: var(--ink); font: 15px var(--sans);
}
.search-input::-webkit-search-cancel-button {
  -webkit-appearance: none; appearance: none; width: 16px; height: 16px; cursor: pointer; background-color: var(--muted);
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M18 6L6 18M6 6l12 12'/%3E%3C/svg%3E") center / contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='black' stroke-width='2' stroke-linecap='round'%3E%3Cpath d='M18 6L6 18M6 6l12 12'/%3E%3C/svg%3E") center / contain no-repeat;
}
.search-input::-webkit-search-cancel-button:hover { background-color: var(--ink); }
.filter { position: relative; flex: none; }
.filter-button {
  position: relative; display: flex; align-items: center; justify-content: center; width: 44px; height: 44px;
  border: 1px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--muted);
}
.filter-button:hover, .filter-button[aria-expanded="true"] { border-color: var(--ink); color: var(--ink); }
.filter-button.active { background: var(--ink); border-color: var(--ink); color: #fff; }
.filter-button > span:first-child { display: flex; }
.filter-button svg { width: 18px; height: 18px; }
.filter-button .count {
  position: absolute; top: -6px; right: -6px; min-width: 18px; height: 18px; padding: 0 5px; border-radius: 999px;
  border: 2px solid var(--surface); background: var(--kite); color: var(--ink); font: 600 10px/14px var(--sans); text-align: center;
}
.menu {
  position: absolute; z-index: 10; top: calc(100% + 6px); right: 0; width: 220px; padding: 6px;
  background: var(--surface); border: 1px solid var(--line); border-radius: 14px;
  box-shadow: 0 12px 32px rgb(17 17 17 / 0.12);
}
.menu-item { display: flex; align-items: center; gap: 10px; padding: 9px 10px; border-radius: 9px; cursor: pointer; font-size: 14px; }
.menu-item:hover { background: var(--soft); }
.menu-item input { position: absolute; opacity: 0; pointer-events: none; }
.menu-item .box {
  display: flex; align-items: center; justify-content: center; flex: none; width: 18px; height: 18px;
  border: 1.5px solid #c9c9c9; border-radius: 5px; color: transparent;
}
.menu-item .box > span { display: flex; }
.menu-item .box svg { width: 12px; height: 12px; stroke-width: 3; }
.menu-item input:checked + .box { background: var(--ink); border-color: var(--ink); color: #fff; }
.menu-item input:focus-visible + .box { outline: 2px solid var(--ink); outline-offset: 2px; }
.menu-label { flex: 1; }
.menu-divider { margin: 4px 6px; border: none; border-top: 1px solid var(--line); }

.empty {
  display: flex; flex-direction: column; align-items: center; margin-top: 12px; padding: 28px 20px 22px;
  border: 1px solid var(--line); border-radius: 16px; text-align: center;
  background: radial-gradient(120% 80% at 50% 0%, rgb(252 193 1 / 0.10), transparent 60%);
}
.empty-art {
  display: flex; align-items: center; justify-content: center; width: 52px; height: 52px; border-radius: 999px;
  background: var(--surface); border: 1px solid var(--line); color: var(--ink); box-shadow: 0 6px 18px rgb(17 17 17 / 0.06);
}
.empty-art > span { display: flex; }
.empty-art svg { width: 24px; height: 24px; }
.empty-title { margin: 14px 0 0; font: 600 16px/1.3 var(--display); letter-spacing: -0.01em; overflow-wrap: anywhere; }
.empty-text { margin: 6px 0 0; max-width: 300px; font-size: 13px; color: var(--muted); }
.suggestions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; margin-top: 14px; }
.suggestion {
  display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 14px 0 6px;
  border: 1px solid var(--line); border-radius: 999px; background: var(--surface); font: 500 13px var(--sans);
}
.suggestion:hover:enabled { border-color: var(--ink); }
.suggestion .icon, .suggestion .tile { width: 24px; height: 24px; border-radius: 999px; object-fit: cover; }
.suggestion .tile { display: flex; align-items: center; justify-content: center; background: var(--ink); color: #fff; }
.suggestion .tile svg { width: 14px; height: 14px; }
.link {
  margin-top: 14px; padding: 0; border: none; background: none; color: var(--muted);
  font: 13px var(--sans); text-decoration: underline; text-underline-offset: 3px;
}
.link:hover { color: var(--ink); }
[hidden] { display: none !important; }
.sheet-header { position: relative; display: flex; align-items: center; justify-content: center; min-height: 40px; }
.sheet-header h2 { font-size: 17px; font-weight: 600; letter-spacing: -0.025em; }
.back {
  position: absolute; left: 0; display: flex; align-items: center; justify-content: center;
  width: 40px; height: 40px; border: none; border-radius: 999px; background: none;
}
.back:hover:enabled { background: var(--soft); }
.back:disabled { opacity: 0.35; }
.back svg { width: 20px; height: 20px; }

.group { margin-top: 12px; border: 1px solid var(--line); border-radius: 16px; overflow: hidden; }
.option {
  display: flex; align-items: center; gap: 14px; width: 100%; padding: 14px 16px;
  border: none; border-top: 1px solid var(--line); background: none; text-align: left; font-family: var(--sans);
}
.option:first-child { border-top: none; }
.option:hover:enabled { background: rgb(244 244 244 / 0.7); }
.option:disabled > * { opacity: 0.5; }
.option .icon, .option .tile { width: 32px; height: 32px; flex: none; border-radius: 999px; object-fit: cover; }
.option .tile { display: flex; align-items: center; justify-content: center; background: var(--ink); color: #fff; }
.option .tile svg { width: 16px; height: 16px; }
.option .text { flex: 1; min-width: 0; }
.option .name { display: block; font-size: 15px; font-weight: 500; }
.option .sub { display: block; margin-top: 2px; font-size: 13px; line-height: 1.35; color: var(--muted); }
.option .end { width: 16px; height: 16px; flex: none; color: rgb(138 138 138 / 0.7); transition: transform 150ms; }
.option:hover:enabled .end { transform: translateX(2px); }

.rows { margin-top: 28px; }
.row { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 52px; padding: 10px 0; border-top: 1px solid var(--line); }
.row:first-child { border-top: none; }
.row .label { flex: none; font-size: 14px; color: var(--muted); }
.row .value { display: flex; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; font-size: 14px; font-weight: 500; overflow-wrap: anywhere; text-align: right; }
.row .value img, .row .value .tile { width: 20px; height: 20px; flex: none; border-radius: 999px; object-fit: cover; }
.row .value .wallet-icon { border-radius: 6px; }
.row .value .tile { display: flex; align-items: center; justify-content: center; background: var(--ink); color: #fff; }
.row .value .tile svg { width: 12px; height: 12px; }
.row .value .spin { color: var(--muted); }
.row .value .balance { display: inline-flex; align-items: center; gap: 4px; }
.balance-toggle {
  display: inline-flex; align-items: center; justify-content: center;
  width: 24px; height: 24px; padding: 0; margin: 0 -4px 0 0;
  border: none; border-radius: 999px; background: none; color: var(--muted);
}
.balance-toggle:hover { background: var(--soft); color: var(--ink); }
.balance-toggle:focus-visible { outline: 2px solid var(--ink); outline-offset: 2px; }
.balance-toggle svg { width: 16px; height: 16px; }
.balance-toggle > span { display: flex; }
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
.error {
  display: flex; align-items: center; gap: 8px; margin-top: 16px; padding: 12px 14px; border-radius: 12px;
  background: rgb(239 68 68 / 0.08); color: var(--danger); font-size: 13px; overflow-wrap: anywhere;
}
.error > span { display: flex; flex: none; }
.error svg { width: 16px; height: 16px; }

.spin { width: 16px; height: 16px; animation: spin 800ms linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation-duration: 1ms !important; } }
`;
