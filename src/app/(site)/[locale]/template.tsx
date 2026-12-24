"use client";

import { useEffect, useState, ViewTransition } from "react";

// App Router re-mounts template.tsx on every navigation, so wrapping it in a
// <ViewTransition> animates the old page out and the new one in (Next's
// experimental.viewTransition runs route changes as view transitions).
// Links can tag the direction: transitionTypes={["nav-forward"]} going deeper
// (list → item), ["nav-back"] coming back. CSS is in globals.css.
//
// The very first load isn't a transition, so it gets the plain CSS fade-in.
let firstMount = true;

const BY_TYPE = {
  "nav-forward": "nav-forward",
  "nav-back": "nav-back",
  default: "page",
};

export default function Template({ children }: { children: React.ReactNode }) {
  const [initial] = useState(() => firstMount);
  useEffect(() => {
    firstMount = false;
  }, []);
  return (
    <ViewTransition enter={BY_TYPE} exit={BY_TYPE} default="none">
      <div className={initial ? "page-enter" : undefined}>{children}</div>
    </ViewTransition>
  );
}
