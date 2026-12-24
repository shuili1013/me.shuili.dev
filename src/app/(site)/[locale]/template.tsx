"use client";

import { useEffect, useState, ViewTransition } from "react";
import { usePathname } from "next/navigation";

// Every route change is an exit of the old page and an enter of the new one:
// the <ViewTransition> is keyed by pathname (template.tsx alone only re-mounts
// when the segment right below [locale] changes, so /notes → /notes/graph
// wouldn't animate). Next's experimental.viewTransition runs route changes as
// view transitions.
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
  const pathname = usePathname();
  const [initial] = useState(() => firstMount);
  useEffect(() => {
    firstMount = false;
  }, []);
  return (
    <ViewTransition key={pathname} enter={BY_TYPE} exit={BY_TYPE} default="none">
      <div className={initial ? "page-enter" : undefined}>{children}</div>
    </ViewTransition>
  );
}
