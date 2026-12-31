import { submitToSheet } from "@/lib/submitToSheet";

/**
 * Logs every WhatsApp, phone-call, email and booking-button (CTA) click on the site to the leads sheet
 * (Appointments tab), with the page it came from. These rows carry no name or
 * number — the visitor's details only appear when they actually message or call.
 */
let last = 0;

export function trackLeadClicks() {
  if (typeof window === "undefined" || navigator.webdriver) return; // skip prerender bot
  document.addEventListener(
    "click",
    (e) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a, button") as
        | HTMLAnchorElement
        | HTMLButtonElement
        | null;
      if (!a) return;
      const href = (a as HTMLAnchorElement).href || "";
      const label = (a.textContent || a.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 80);
      const isWa = /wa\.me|api\.whatsapp\.com|whatsapp:/i.test(href);
      const isCall = href.startsWith("tel:");
      const isMail = href.startsWith("mailto:");
      // Booking / contact buttons (e.g. "Book Now" that opens the popup). Form submit
      // buttons are skipped — the form itself is saved as a lead.
      const isCta =
        !(a instanceof HTMLButtonElement && a.type === "submit") &&
        /book|consult|appointment|contact|enquir|inquir|apply|call|whatsapp|get started|quote/i.test(label);
      if (!isWa && !isCall && !isMail && !isCta) return;
      const now = Date.now();
      if (now - last < 3000) return; // ignore double clicks
      last = now;
      const kind = isWa ? "WhatsApp" : isCall ? "Call" : isMail ? "Email" : "CTA";
      submitToSheet({
        name: `${kind} click`,
        phone: "",
        category: location.pathname,
        message: `Page: ${location.pathname}${label ? ` · Button: ${label}` : ""}`,
        source: `${kind} Click`,
      }).catch(() => {});
    },
    { capture: true }
  );
}

/**
 * Partly filled forms: if someone types a name or number into any form but
 * doesn't press submit, save what they typed as a "Partial Form" row — after
 * 20 seconds without typing, or when they leave / close the page.
 */
type Snap = { name: string; phone: string; category: string; message: string };
const sent = new WeakMap<HTMLFormElement, string>();
const submitted = new WeakSet<HTMLFormElement>();
const timers = new WeakMap<HTMLFormElement, number>();
const touched = new Set<HTMLFormElement>();
const latest = new WeakMap<HTMLFormElement, Snap>(); // kept so a closed popup can still be saved

function snapshot(form: HTMLFormElement): Snap {
  const val = (sel: string) =>
    ((form.querySelector(sel) as HTMLInputElement | null)?.value || "").trim();
  return {
    name:
      val('input[name="name"]') ||
      val('input:not([type="tel"]):not([type="date"]):not([type="hidden"]):not([type="checkbox"]):not([name="phone"])'),
    phone: val('input[type="tel"]') || val('input[name="phone"]'),
    category: val("select"),
    message: val("textarea"),
  };
}

function sendPartial(form: HTMLFormElement) {
  if (submitted.has(form)) return;
  const s = form.isConnected ? snapshot(form) : latest.get(form);
  if (!s) return;
  const digits = s.phone.replace(/\D/g, "");
  if (digits.length < 4 && s.name.length < 2) return; // nothing useful typed
  const key = JSON.stringify(s);
  if (sent.get(form) === key) return; // same data already saved
  sent.set(form, key);
  submitToSheet({
    name: s.name || "(no name)",
    phone: s.phone,
    category: s.category || location.pathname,
    message: `NOT SUBMITTED · Page: ${location.pathname}${s.message ? ` · ${s.message}` : ""}`,
    source: "Partial Form (not submitted)",
  }).catch(() => {});
}

export function trackPartialForms() {
  if (typeof window === "undefined" || navigator.webdriver) return;
  document.addEventListener(
    "input",
    (e) => {
      const form = (e.target as HTMLElement | null)?.closest?.("form") as HTMLFormElement | null;
      if (!form || submitted.has(form)) return;
      touched.add(form);
      latest.set(form, snapshot(form));
      window.clearTimeout(timers.get(form));
      timers.set(form, window.setTimeout(() => sendPartial(form), 20000));
    },
    true
  );
  document.addEventListener(
    "submit",
    (e) => {
      const form = e.target as HTMLFormElement;
      submitted.add(form);
      window.clearTimeout(timers.get(form));
    },
    true
  );
  const flush = () => touched.forEach((f) => sendPartial(f));
  window.addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") flush();
  });
  // Popup closed (form removed from the page) — save what was typed before it disappears.
  new MutationObserver(() => {
    touched.forEach((f) => {
      if (!f.isConnected) {
        touched.delete(f);
        window.clearTimeout(timers.get(f));
        // Let a real submit (which may unmount the form) register first.
        window.setTimeout(() => sendPartial(f), 1500);
      }
    });
  }).observe(document.body, { childList: true, subtree: true });
}
