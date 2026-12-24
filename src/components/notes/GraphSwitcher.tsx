"use client";

import { useEffect, useState } from "react";
import type { GraphData } from "@/sanity/notes";
import { NoteGraph } from "./NoteGraph";
import { NoteGraph3D } from "./NoteGraph3D";

/** The /notes/graph view: 3D by default, with a 2D / 3D switch (remembered). */
export function GraphSwitcher({
  data,
  locale,
  className = "",
}: {
  data: GraphData;
  locale: string;
  className?: string;
}) {
  const [mode, setMode] = useState<"3d" | "2d">("3d");

  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (localStorage.getItem("graph-mode") === "2d") setMode("2d");
    } catch {}
  }, []);

  const choose = (next: "3d" | "2d") => {
    setMode(next);
    try {
      localStorage.setItem("graph-mode", next);
    } catch {}
  };

  return (
    <div className="relative">
      <div className="absolute top-3 right-3 z-10 flex border border-border bg-background/80 text-xs backdrop-blur">
        {(["3d", "2d"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => choose(m)}
            aria-pressed={mode === m}
            className={`px-2.5 py-1 uppercase ${
              mode === m ? "bg-accent/15 text-accent" : "text-muted hover:text-foreground"
            }`}
          >
            {m}
          </button>
        ))}
      </div>
      {mode === "3d" ? (
        <NoteGraph3D data={data} locale={locale} className={className} />
      ) : (
        <NoteGraph data={data} locale={locale} className={className} />
      )}
    </div>
  );
}
