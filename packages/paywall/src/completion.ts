import { icons, kiteMark } from "./browser/icons";
import { version } from "../package.json";

export type PaymentCompleteOptions = {
  title?: string;
  amount?: string;
  quote?: string;
  network?: {
    name?: string;
    icon?: string;
  };
  payer?: {
    address?: string;
    explorerUrl?: string;
  };
  transaction?: {
    hash?: string;
    explorerUrl?: string;
  };
  returnUrl?: string | null;
};

const escapeHtml = (value: string) => {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
};

const webUrl = (value?: string | null) => {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (
      url.username ||
      url.password ||
      (url.protocol !== "https:" && url.protocol !== "http:")
    ) {
      return null;
    }

    const hadRootSlash = /^https?:\/\/[^/?#]+\/(?:[?#]|$)/i.test(value);
    return url.pathname === "/" && !hadRootSlash
      ? `${url.origin}${url.search}${url.hash}`
      : url.toString();
  } catch {
    return null;
  }
};

const imageUrl = (value?: string) => {
  if (!value) return null;
  if (
    /^data:image\/(?:svg\+xml|png|jpe?g|webp);base64,[a-z\d+/]+=*$/i.test(value)
  ) {
    return value;
  }

  return webUrl(value);
};

const shortValue = (value: string) => {
  return value.length > 18 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;
};

const scriptJson = (value: string) => {
  return JSON.stringify(value)
    .replaceAll("<", "\\u003c")
    .replaceAll(">", "\\u003e")
    .replaceAll("&", "\\u0026")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
};

const explorerValue = (value: string | undefined, url?: string) => {
  if (!value) return '<span class="value">Unavailable</span>';

  const label = shortValue(value);
  const safeUrl = webUrl(url);
  return safeUrl
    ? `<a class="value-link" href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer" title="${escapeHtml(value)}"><span>${escapeHtml(label)}</span>${icons.externalLink}</a>`
    : `<span class="value" title="${escapeHtml(value)}">${escapeHtml(label)}</span>`;
};

const styles = (assets: string) => `
  @font-face {
    font-family: "DM Sans";
    src: url("${assets}/dm-sans-latin-wght-normal.woff2") format("woff2");
    font-weight: 100 1000;
    font-display: swap;
  }
  @font-face {
    font-family: "Bricolage Grotesque";
    src: url("${assets}/bricolage-grotesque-latin-wght-normal.woff2") format("woff2");
    font-weight: 200 800;
    font-display: swap;
  }
  :root {
    --fallback: ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
    --sans: "DM Sans", var(--fallback);
    --display: "Bricolage Grotesque", var(--fallback);
    --page: #f5f5f5;
    --surface: #fff;
    --ink: #111;
    --muted: #8a8a8a;
    --line: #ececec;
    --kite: #fcc101;
  }
  * { box-sizing: border-box; }
  html, body { margin: 0; min-height: 100%; }
  body { background: var(--page); color: var(--ink); font: 16px/1.5 var(--sans); -webkit-font-smoothing: antialiased; }
  a { color: inherit; }
  .center { min-height: 100vh; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 20px; padding: 24px 12px; }
  .sheet { width: 100%; max-width: 480px; padding: 32px 20px; background: var(--surface); border: 1px solid var(--line); border-radius: 28px; }
  .success-icon { display:block; width: 5rem; height: 5rem; margin: 0 auto 30px;  }
  h1 { margin: 0; font: 600 28px/1.15 var(--display); letter-spacing: -0.025em; text-align: center; }
  .description { margin: 8px 0 0; color: var(--muted); font-size: 15px; line-height: 1.45; text-align: center; }
  .paid { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; margin-top: 28px; padding: 20px 0; border-top: 1px solid var(--line); border-bottom: 1px solid var(--line); }
  .label { flex: none; color: var(--muted); font-size: 14px; }
  .amount { text-align: right; }
  .amount strong { display: block; font: 600 28px/1.15 var(--display); letter-spacing: -0.025em; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
  .amount span { display: block; margin-top: 3px; color: var(--muted); font-size: 13px; }
  .details { margin: 0; }
  .detail { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 54px; padding: 12px 0; border-bottom: 1px solid var(--line); }
  .details .detail:last-child { border-bottom: none; }
  .detail dt { flex: none; color: var(--muted); font-size: 14px; }
  .detail dd { display: flex; align-items: center; justify-content: flex-end; gap: 8px; min-width: 0; margin: 0; font-size: 14px; font-weight: 500; text-align: right; overflow-wrap: anywhere; }
  .detail dd a { display: flex; align-items: center; gap: 4px; }
  .detail dd a span { shrink: 0; }
  .detail dd a svg { width: 1rem; height: 1rem; }
  .network-icon { width: 20px; height: 20px; flex: none; border-radius: 50%; object-fit: cover; }
  .value-link { color: var(--ink); text-decoration: underline; text-decoration-color: #c9c9c9; text-underline-offset: 3px; overflow-wrap: anywhere; }
  .value-link:hover { text-decoration-color: var(--ink); }
  .primary { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 48px; margin-top: 24px; padding: 12px 20px; border-radius: 999px; background: var(--ink); color: #fff; font: 500 15px var(--display); text-align: center; text-decoration: none; }
  .primary:hover { background: rgb(17 17 17 / 0.85); }
  .powered { display: flex; align-items: center; gap: 4px; color: var(--muted); font-size: 12px; text-decoration: none; }
  .powered strong { display: flex; align-items: center; gap: 4px; color: rgb(17 17 17 / 0.7); font-weight: 600; }
  .powered svg { width: 16px; height: 16px; }
  @media (min-width: 640px) { .sheet { min-height: 520px; padding: 40px 32px; } }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { scroll-behavior: auto !important; } }
`;

export const paymentComplete = (options: PaymentCompleteOptions) => {
  const returnUrl = webUrl(options.returnUrl);
  const icon = imageUrl(options.network?.icon);
  const present = (value?: string) => value?.trim() || undefined;
  const title = present(options.title);
  const amount = present(options.amount);
  const quote = present(options.quote);
  const network = present(options.network?.name);
  const payer = present(options.payer?.address);
  const transaction = present(options.transaction?.hash);
  const paid =
    amount || quote
      ? `
            <div class="paid">
              <span class="label">Amount paid</span>
              <span class="amount">
                ${amount ? `<strong>${escapeHtml(amount)}</strong>` : ""}
                ${quote ? `<span>${escapeHtml(quote)}</span>` : ""}
              </span>
            </div>`
      : "";
  const rows = [
    title
      ? `<div class="detail"><dt>Title</dt><dd class="value">${escapeHtml(title)}</dd></div>`
      : "",
    network
      ? `<div class="detail"><dt>Network</dt><dd>${icon ? `<img class="network-icon" src="${escapeHtml(icon)}" alt="">` : ""}${escapeHtml(network)}</dd></div>`
      : "",
    payer
      ? `<div class="detail"><dt>Payer</dt><dd>${explorerValue(payer, options.payer?.explorerUrl)}</dd></div>`
      : "",
    transaction
      ? `<div class="detail"><dt>Transaction</dt><dd>${explorerValue(transaction, options.transaction?.explorerUrl)}</dd></div>`
      : "",
  ].filter(Boolean);
  const details = rows.length
    ? `
            <dl class="details">
              ${rows.join("\n              ")}
            </dl>`
    : "";
  const assets = `https://cdn.jsdelivr.net/npm/@kite-01/paywall@${version}/dist/browser/fonts`;
  const countdown = returnUrl
    ? `
        <a class="primary" href="${escapeHtml(returnUrl)}">Continue to app (<span id="countdown">5s</span>)</a>
        <script>
          (() => {
            const destination = ${scriptJson(returnUrl)};
            const deadline = Date.now() + 5000;
            const countdown = document.getElementById("countdown");
            const update = () => {
              const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
              countdown.textContent = seconds + "s";
              if (seconds === 0) {
                location.replace(destination);
              } else {
                setTimeout(update, 100);
              }
            };
            setTimeout(update, 100);
          })();
        </script>
      `
    : "";

  return `
    <!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width,initial-scale=1">
        <meta name="robots" content="noindex">
        <title>Payment complete</title>
        <style>${styles(assets)}</style>
      </head>
      <body>
        <main class="center">
          <section class="sheet" aria-live="polite">
            <img class="success-icon" src="${icons.checkmark}" />
            <!--<div class="success-icon" role="img" aria-label="Payment succeeded">
              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" fill="none" aria-hidden="true">
                <circle cx="24" cy="24" r="18" stroke="currentColor" stroke-width="3"/>
                <path d="m15 24 6 6 13-14" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>
              </svg>
            </div>-->
            
            <h1>Payment complete</h1>

            ${paid}
            ${details}

            ${countdown}
          </section>

          <a class="powered" href="https://usekite.tech" target="_blank" rel="noreferrer">
            <span>Powered by</span><strong>${kiteMark}Kite</strong>
          </a>
        </main>
      </body>
    </html>`;
};
