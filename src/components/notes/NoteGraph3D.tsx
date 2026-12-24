"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import type { ConfigOptions, ForceGraph3DInstance } from "3d-force-graph";
import type { GraphData, GraphNode } from "@/sanity/notes";
import { startNavProgress } from "@/components/NavProgress";
import { FORWARD } from "@/components/vt";

type SimNode = GraphNode & { x?: number; y?: number; z?: number };
type SimLink = { source?: string | number | SimNode; target?: string | number | SimNode };

const idOf = (end: SimLink["source"]) => (typeof end === "object" ? end.id : end);

function themeColors() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    fg: v("--foreground", "#e6e6e6"),
    muted: v("--muted", "#808080"),
    border: v("--border", "#242424"),
    accent: v("--accent", "#fbe1a4"),
  };
}

/**
 * 3D version of the notes graph (3d-force-graph / three.js): notes are spheres,
 * [[links]] are lines, titles float beside them. Drag to orbit, scroll to zoom,
 * hover to highlight neighbours, click to open. Slowly turns while idle.
 */
export function NoteGraph3D({
  data,
  locale,
  className = "",
}: {
  data: GraphData;
  locale: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const el = ref.current;
    if (!el || data.nodes.length === 0) return;
    let disposed = false;
    let cleanup = () => {};

    Promise.all([
      import("3d-force-graph"),
      import("three-spritetext"),
      import("three"),
      import("d3-force-3d"),
    ]).then(
      ([{ default: ForceGraph3D }, { default: SpriteText }, THREE, { forceX, forceY, forceZ }]) => {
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
        const lit = (id: string) => !hover || id === hover || Boolean(neighbours.get(hover)?.has(id));
        const radius = (n: SimNode) => 3 + Math.sqrt(n.degree) * 1.8;

        // One sphere + label per node; recoloured on hover / theme change.
        const objects = new Map<
          string,
          {
            sphere: InstanceType<typeof THREE.Mesh>;
            label: InstanceType<typeof SpriteText>;
          }
        >();
        const paint = () => {
          for (const n of nodes) {
            const o = objects.get(n.id);
            if (!o) continue;
            const on = lit(n.id);
            const mat = o.sphere.material as InstanceType<typeof THREE.MeshLambertMaterial>;
            mat.color.set(n.id === hover ? colors.accent : on ? colors.fg : colors.muted);
            mat.opacity = on ? 0.95 : 0.25;
            o.label.color = n.id === hover ? colors.accent : colors.fg;
            o.label.material.opacity = on ? 1 : 0.2;
          }
        };

        const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

        // The default export isn't generic; give it our node / link types.
        const Graph = ForceGraph3D as unknown as new (
          element: HTMLElement,
          config?: ConfigOptions,
        ) => ForceGraph3DInstance<SimNode, SimLink>;
        const graph: ForceGraph3DInstance<SimNode, SimLink> = new Graph(el, { controlType: "orbit" })
          .width(el.clientWidth)
          .height(el.clientHeight)
          .backgroundColor("rgba(0,0,0,0)")
          .showNavInfo(false)
          .graphData({ nodes, links })
          .nodeId("id")
          .nodeLabel(() => "")
          .nodeThreeObject((node: SimNode) => {
            const group = new THREE.Group();
            const sphere = new THREE.Mesh(
              new THREE.SphereGeometry(radius(node), 20, 14),
              new THREE.MeshLambertMaterial({ color: colors.fg, transparent: true, opacity: 0.95 }),
            );
            const label = new SpriteText(node.title, 5, colors.fg);
            label.fontFace = 'ui-monospace, "Noto Sans TC", monospace';
            label.material.depthWrite = false;
            label.material.transparent = true;
            label.position.y = -(radius(node) + 5);
            group.add(sphere, label);
            objects.set(node.id, { sphere, label });
            return group;
          })
          .linkColor((l: SimLink) =>
            hover && (idOf(l.source) === hover || idOf(l.target) === hover) ? colors.accent : colors.muted,
          )
          .linkOpacity(0.5)
          .linkWidth((l: SimLink) =>
            hover && (idOf(l.source) === hover || idOf(l.target) === hover) ? 0.8 : 0,
          )
          .onNodeHover((node: SimNode | null) => {
            hover = node?.id ?? null;
            el.style.cursor = node ? "pointer" : "grab";
            paint();
            // Refresh link colours / widths.
            graph.linkColor(graph.linkColor()).linkWidth(graph.linkWidth());
          })
          .onNodeClick((node: SimNode) => {
            startNavProgress();
            router.push(`/${locale}${node.path}/`, { transitionTypes: FORWARD });
          })
          .cooldownTicks(150)
          .onEngineStop(() => graph.zoomToFit(600, 60));

        graph.d3Force("charge")?.strength?.(-90);
        // Gentle pull to the centre so unlinked notes don't float away.
        graph.d3Force("x", forceX(0).strength(0.06));
        graph.d3Force("y", forceY(0).strength(0.06));
        graph.d3Force("z", forceZ(0).strength(0.06));

        // Idle auto-rotate (OrbitControls); stops while the user interacts.
        const controls = graph.controls() as {
          autoRotate?: boolean;
          autoRotateSpeed?: number;
          addEventListener?: (t: string, f: () => void) => void;
        };
        if (!reduceMotion) {
          controls.autoRotate = true;
          controls.autoRotateSpeed = 0.6;
          let resume: number | undefined;
          controls.addEventListener?.("start", () => {
            controls.autoRotate = false;
            clearTimeout(resume);
          });
          controls.addEventListener?.("end", () => {
            clearTimeout(resume);
            resume = window.setTimeout(() => (controls.autoRotate = true), 4000);
          });
        }

        const resize = new ResizeObserver(() => graph.width(el.clientWidth).height(el.clientHeight));
        resize.observe(el);
        const theme = new MutationObserver(() => {
          colors = themeColors();
          paint();
          graph.linkColor(graph.linkColor());
        });
        theme.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

        cleanup = () => {
          resize.disconnect();
          theme.disconnect();
          graph.pauseAnimation();
          graph._destructor();
          el.replaceChildren();
        };
      },
    );

    return () => {
      disposed = true;
      cleanup();
    };
  }, [data, locale, router]);

  return <div ref={ref} className={`touch-none ${className}`} style={{ cursor: "grab" }} />;
}
