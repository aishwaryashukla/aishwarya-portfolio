type GtagParams = Record<string, string | number | boolean>;

declare global {
  interface Window {
    gtag?: (command: "event", name: string, params?: GtagParams) => void;
  }
}

/**
 * Sends a Google Analytics event when GA is loaded (production builds only) and
 * does nothing otherwise. Never pass anything a visitor typed: names only.
 */
export function trackEvent(name: string, params?: GtagParams) {
  if (typeof window === "undefined" || typeof window.gtag !== "function") return;
  window.gtag("event", name, params);
}
