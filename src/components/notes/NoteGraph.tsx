"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { GraphData, GraphNode } from "@/sanity/notes";
import { startNavProgress } from "@/components/NavProgress";
import { FORWARD } from "@/components/vt";

type SimNode = GraphNode & { x?: number; y?: number };
type SimLink = { source: string | SimNode; target: string | SimNode };

const idOf = (end: string | SimNode) => (typeof end === "string" ? end : end.id);

/** Read the site's theme colours (they change with the light/dark toggle). */
function themeColors() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) =>
    css.getPropertyValue(name).trim() || fallback;
  return {
    fg: v("--foreground", "#e6e6e6"),
    muted: v("--muted", "#808080"),
    border: v("--border", "#242424"),
    bg: v("--background", "#0b0b0b"),
    accent: v("--accent", "#fbe1a4"),
  };
}

/**
 * Obsidian-style graph: notes are dots, [[links]] are lines. Hovering a note
 * highlights it and its neighbours; clicking opens it. `currentId` is drawn
 * brighter (the note being read).
 */
export function NoteGraph({
  data,
  locale,
  currentId,
  className = "",
  labelsAlways = false,
}: {
  data: GraphData;
  locale: string;
  currentId?: string;
  className?: string;
  /** Always draw titles (small graphs); otherwise only when zoomed in. */
  labelsAlways?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const el = ref.current;
    if (!el || data.nodes.length === 0) return;
    let disposed = false;
    let cleanup = () => {};

    Promise.all([import("force-graph"), import("d3-force-3d")]).then(
      ([{ default: ForceGraph }, { forceX, forceY }]) => {
      if (disposed) return;

      const nodes: SimNode[] = data.nodes.map((n) => ({ ...n }));
      const links: SimLink[] = data.links.map((l) => ({ ...l }));
      const neighbours = new Map<string, Set<string>>(nodes.map((n) => [n.id, new Set()]));
      for (const l of data.links) {
        neighbours.get(l.source)?.add(l.target);
        neighbours.get(l.target)?.add(l.source);
      }

      let colors = themeColors();
      let hover: string | null = null;
      const lit = (id: string) =>
        !hover || id === hover || Boolean(neighbours.get(hover)?.has(id));
      const radius = (n: SimNode) => 3 + Math.sqrt(n.degree) * 1.6;

      const graph = new ForceGraph<SimNode, SimLink>(el)
        .width(el.clientWidth)
        .height(el.clientHeight)
        .backgroundColor("rgba(0,0,0,0)")
        .graphData({ nodes, links })
        .nodeId("id")
        .nodeLabel(() => "")
        .linkColor((l) => {
          const on = hover && (idOf(l.source) === hover || idOf(l.target) === hover);
          return on ? colors.accent : colors.border;
        })
        .linkWidth((l) =>
          hover && (idOf(l.source) === hover || idOf(l.target) === hover) ? 1.5 : 1,
        )
        .nodeCanvasObject((node, ctx, scale) => {
          const r = radius(node);
          const isCurrent = node.id === currentId;
          const on = lit(node.id);
          ctx.globalAlpha = on ? 1 : 0.25;
          ctx.beginPath();
          ctx.arc(node.x!, node.y!, r, 0, 2 * Math.PI);
          ctx.fillStyle = isCurrent || node.id === hover ? colors.accent : colors.muted;
          ctx.fill();
          if (isCurrent) {
            ctx.lineWidth = 1.5 / scale;
            ctx.strokeStyle = colors.accent;
            ctx.beginPath();
            ctx.arc(node.x!, node.y!, r + 3 / scale + 1, 0, 2 * Math.PI);
            ctx.stroke();
          }
          const showLabel =
            labelsAlways || scale > 1.4 || isCurrent || node.id === hover ||
            (hover && neighbours.get(hover)?.has(node.id));
          if (showLabel) {
            const size = Math.max(11 / scale, 2);
            ctx.font = `${size}px ui-monospace, "Noto Sans TC", monospace`;
            ctx.textAlign = "center";
            ctx.textBaseline = "top";
            ctx.fillStyle = on ? colors.fg : colors.muted;
            const below = r + (isCurrent ? 3 / scale + 2.5 : 0) + 2 / scale;
            ctx.fillText(node.title, node.x!, node.y! + below);
          }
          ctx.globalAlpha = 1;
        })
        .nodePointerAreaPaint((node, color, ctx) => {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(node.x!, node.y!, radius(node) + 4, 0, 2 * Math.PI);
          ctx.fill();
        })
        .onNodeHover((node) => {
          hover = node?.id ?? null;
          el.style.cursor = node ? "pointer" : "grab";
        })
        .onNodeClick((node) => {
          if (node.id === currentId) return;
          startNavProgress();
          router.push(`/${locale}${node.path}/`, { transitionTypes: FORWARD });
        })
        .cooldownTicks(120)
        .onEngineStop(() => {
          // Fit everything, but don't blow a 2–3 note graph up to giant dots.
          graph.zoomToFit(0, 40);
          if (graph.zoom() > 2.2) graph.zoom(2.2);
        });

      graph.d3Force("charge")?.strength?.(-120);
      // Gentle pull to the centre so unlinked notes don't drift off-screen.
      graph.d3Force("x", forceX(0).strength(0.08));
      graph.d3Force("y", forceY(0).strength(0.08));

      // Follow container size and theme changes.
      const resize = new ResizeObserver(() =>
        graph.width(el.clientWidth).height(el.clientHeight),
      );
      resize.observe(el);
      const theme = new MutationObserver(() => {
        colors = themeColors();
      });
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

      cleanup = () => {
        resize.disconnect();
        theme.disconnect();
        graph._destructor();
        el.replaceChildren();
      };
      },
    );

    return () => {
      disposed = true;
      cleanup();
    };
  }, [data, locale, currentId, labelsAlways, router]);

  return <div ref={ref} className={`touch-none ${className}`} style={{ cursor: "grab" }} />;
}
