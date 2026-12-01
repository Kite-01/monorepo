export const styles = `
:root {
  --bg: #f6f6f4;
  --card: #ffffff;
  --text: #17171a;
  --muted: #6b6b73;
  --line: #e4e4e0;
  --accent: #17171a;
  --accent-text: #ffffff;
  --hover: #f1f1ee;
  --error-bg: #fdeceb;
  --error: #b3261e;
  --ok: #1d7a46;
  --badge: #fff4d6;
  --badge-text: #7a5600;
  color-scheme: light dark;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #111113;
    --card: #1b1b1e;
    --text: #f2f2f0;
    --muted: #9a9aa2;
    --line: #2c2c31;
    --accent: #f2f2f0;
    --accent-text: #111113;
    --hover: #24242a;
    --error-bg: #3a1c1a;
    --error: #ffb4ab;
    --ok: #6fd69a;
    --badge: #3a2f12;
    --badge-text: #f5d27a;
  }
}
* { box-sizing: border-box; }
html, body { margin: 0; }
body {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 24px 16px;
  background: var(--bg);
  color: var(--text);
  font: 15px/1.5 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
}
.card {
  width: 100%;
  max-width: 420px;
  background: var(--card);
  border: 1px solid var(--line);
  border-radius: 16px;
  padding: 24px;
}
.app { display: flex; align-items: center; gap: 10px; margin-bottom: 20px; color: var(--muted); font-size: 14px; }
.app img { width: 24px; height: 24px; border-radius: 6px; }
.badge { margin-left: auto; background: var(--badge); color: var(--badge-text); font-size: 12px; padding: 2px 8px; border-radius: 999px; }
h1 { font-size: 20px; margin: 0 0 4px; }
.description { color: var(--muted); margin: 0 0 20px; overflow-wrap: anywhere; }
.price { font-size: 32px; font-weight: 600; letter-spacing: -0.02em; margin: 0 0 20px; }
.label { font-size: 13px; color: var(--muted); margin: 0 0 8px; }
.chains { display: grid; gap: 8px; }
button { font: inherit; color: inherit; }
.chain {
  display: flex; align-items: center; gap: 12px; width: 100%;
  padding: 12px 14px; text-align: left; cursor: pointer;
  background: transparent; border: 1px solid var(--line); border-radius: 12px;
}
.chain:hover:not(:disabled) { background: var(--hover); }
.chain:disabled { cursor: default; opacity: 0.6; }
.chain img, .chain .dot { width: 28px; height: 28px; border-radius: 50%; flex: none; }
.chain .dot { background: var(--line); }
.chain .name { font-weight: 500; }
.chain .amount { margin-left: auto; color: var(--muted); font-size: 14px; white-space: nowrap; }
.selected { display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 1px solid var(--line); border-radius: 12px; margin-bottom: 12px; }
.selected img { width: 28px; height: 28px; border-radius: 50%; }
.selected .change { margin-left: auto; background: none; border: none; color: var(--muted); cursor: pointer; text-decoration: underline; padding: 0; }
.rows { display: grid; gap: 6px; margin: 0 0 16px; font-size: 14px; }
.row { display: flex; justify-content: space-between; gap: 12px; }
.row span:first-child { color: var(--muted); }
.row span:last-child { overflow-wrap: anywhere; text-align: right; }
.primary {
  width: 100%; padding: 12px; border-radius: 12px; border: none; cursor: pointer;
  background: var(--accent); color: var(--accent-text); font-weight: 600;
}
.primary:disabled { opacity: 0.6; cursor: default; }
.secondary { width: 100%; margin-top: 8px; padding: 10px; border-radius: 12px; border: 1px solid var(--line); background: transparent; cursor: pointer; }
.status { margin: 12px 0 0; color: var(--muted); font-size: 14px; text-align: center; }
.error { margin: 12px 0 0; padding: 10px 12px; border-radius: 10px; background: var(--error-bg); color: var(--error); font-size: 14px; overflow-wrap: anywhere; }
.done { color: var(--ok); font-weight: 600; margin: 0 0 12px; }
.content { margin: 16px 0 0; padding: 12px; border: 1px solid var(--line); border-radius: 10px; max-height: 50vh; overflow: auto; white-space: pre-wrap; overflow-wrap: anywhere; font: 13px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; }
.content img { max-width: 100%; }
.footer { margin-top: 20px; font-size: 12px; color: var(--muted); text-align: center; }
.footer a { color: inherit; }
.dialog { position: fixed; inset: 0; display: grid; place-items: center; padding: 16px; background: rgb(0 0 0 / 0.4); }
.dialog .card { max-width: 360px; }
`;
