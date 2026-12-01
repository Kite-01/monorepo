import type { PaywallData } from "../types";
import { mount } from "./app";

const boot = () => {
  const source = document.getElementById("kite-paywall");
  if (!source?.textContent) {
    return;
  }

  const { paymentRequired, config } = JSON.parse(
    source.textContent,
  ) as PaywallData;
  const root = document.createElement("div");
  document.body.replaceChildren(root);

  mount({ root, paymentRequired, config, url: location.href });
};

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
