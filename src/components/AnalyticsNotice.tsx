"use client";

import { useEffect, useSyncExternalStore } from "react";

import { INCLUDE_PARAM, NOTICE_KEY, type ExclusionNotice } from "@/lib/analyticsExclusion";
import styles from "./AnalyticsNotice.module.css";

/**
 * Confirms `?exclude-me` / `?include-me` (see lib/analyticsExclusion). The head
 * script leaves the result in sessionStorage; this shows it once, then clears it.
 */

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): ExclusionNotice | null {
  try {
    const value = sessionStorage.getItem(NOTICE_KEY);
    return value === "excluded" || value === "included" ? value : null;
  } catch {
    return null;
  }
}

function getServerSnapshot() {
  return null;
}

function dismiss() {
  try {
    sessionStorage.removeItem(NOTICE_KEY);
  } catch {
    // Storage blocked: nothing to clear.
  }
  listeners.forEach((listener) => listener());
}

export default function AnalyticsNotice() {
  const notice = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(dismiss, 10000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (!notice) return null;

  return (
    <div className={styles.notice} role="status">
      <span className={styles.dot} data-state={notice} aria-hidden="true" />
      <p className={styles.text}>
        {notice === "excluded"
          ? "Google Analytics won't count visits from this browser any more."
          : "Google Analytics counts visits from this browser again."}
      </p>
      {notice === "excluded" && (
        // A plain link (full page load), so the head script runs again and removes the flag.
        <a className={styles.action} href={`/?${INCLUDE_PARAM}`}>
          Undo
        </a>
      )}
      <button type="button" className={styles.close} onClick={dismiss} aria-label="Dismiss">
        ×
      </button>
    </div>
  );
}
