"use client";

import * as React from "react";
import { clampEmbedHeight, isEmbeddedWindow, postToEmbedParent } from "@/lib/embed/booking-embed";

/**
 * When a booking page runs inside the website widget (an iframe), mark the
 * document so the page can hide its own header, and tell the parent page how
 * tall the content is so an inline widget can grow with it.
 */
export function EmbedBridge() {
  React.useEffect(() => {
    if (!isEmbeddedWindow(window)) return;
    const root = document.documentElement;
    root.dataset.embed = "true";
    postToEmbedParent({ type: "ready" });

    let last = -1;
    const report = () => {
      const height = clampEmbedHeight(document.body.scrollHeight);
      if (height !== last) {
        last = height;
        postToEmbedParent({ type: "resize", height });
      }
    };
    report();
    const observer = new ResizeObserver(report);
    observer.observe(document.body);
    return () => {
      observer.disconnect();
      delete root.dataset.embed;
    };
  }, []);

  return null;
}

export function useIsEmbedded(): boolean {
  const [embedded, setEmbedded] = React.useState(false);
  React.useEffect(() => {
    setEmbedded(isEmbeddedWindow(window));
  }, []);
  return embedded;
}
