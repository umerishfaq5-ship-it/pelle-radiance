import { submitToSheet } from "@/lib/submitToSheet";

/**
 * Logs every WhatsApp and phone-call click on the site to the leads sheet
 * (Appointments tab), with the page it came from. These rows carry no name or
 * number — the visitor's details only appear when they actually message or call.
 */
let last = 0;

export function trackLeadClicks() {
  if (typeof window === "undefined" || navigator.webdriver) return; // skip prerender bot
  document.addEventListener(
    "click",
    (e) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a") as HTMLAnchorElement | null;
      if (!a) return;
      const href = a.href || "";
      const isWa = /wa\.me|api\.whatsapp\.com|whatsapp:/i.test(href);
      const isCall = href.startsWith("tel:");
      if (!isWa && !isCall) return;
      const now = Date.now();
      if (now - last < 3000) return; // ignore double clicks
      last = now;
      const label = (a.textContent || a.getAttribute("aria-label") || "").trim().slice(0, 80);
      submitToSheet({
        name: isWa ? "WhatsApp click" : "Call click",
        phone: "",
        category: document.title.split("|")[0].trim().slice(0, 90),
        message: `Page: ${location.pathname}${label ? ` · Button: ${label}` : ""}`,
        source: isWa ? "WhatsApp Click" : "Call Click",
      }).catch(() => {});
    },
    { capture: true }
  );
}
