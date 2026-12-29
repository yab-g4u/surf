"use client";

import { useEffect, useRef, useState } from "react";
import * as d3 from "d3";
import {
  Share2,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Search,
  ExternalLink,
  Layers
} from "lucide-react";
import { GraphLink, GraphNode } from "./types";

interface RelationshipGraphProps {
  onSearchTopic?: (term: string) => void;
}

const TYPE_COLORS: Record<string, { fill: string; stroke: string; text: string; label: string }> = {
  topic: { fill: "#f1f5f9", stroke: "#64748b", text: "#0f172a", label: "Topic" },
  person: { fill: "#f8fafc", stroke: "#475569", text: "#020617", label: "Person" },
  project: { fill: "#eff6ff", stroke: "#2563eb", text: "#1e3a8a", label: "Project" },
  opportunity: { fill: "#fef3c7", stroke: "#d97706", text: "#78350f", label: "Opportunity" },
  community: { fill: "#f4f4f5", stroke: "#71717a", text: "#18181b", label: "Community" }
};

interface SimNode extends d3.SimulationNodeDatum, GraphNode {}
interface SimLink extends d3.SimulationLinkDatum<SimNode> {
  relationship: string;
}

export function RelationshipGraph({ onSearchTopic }: RelationshipGraphProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [data, setData] = useState<{ nodes: GraphNode[]; links: GraphLink[] } | null>(null);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchGraph() {
      try {
        const res = await fetch("/api/graph");
        const json = await res.json();
        setData(json);
      } catch {
        setData(null);
      } finally {
        setLoading(false);
      }
    }
    fetchGraph();
  }, []);

  useEffect(() => {
    if (!data || !svgRef.current || !containerRef.current) return;

    const width = containerRef.current.clientWidth || 800;
    const height = 520;

    const svg = d3
      .select(svgRef.current)
      .attr("viewBox", [0, 0, width, height].join(" "))
      .attr("width", "100%")
      .attr("height", height);

    svg.selectAll("*").remove();

    const g = svg.append("g");

    // Zoom setup
    const zoom = d3
      .zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.4, 3])
      .on("zoom", (event) => {
        g.attr("transform", event.transform);
      });

    svg.call(zoom);

    // Prepare simulation data
    const nodes: SimNode[] = data.nodes.map((d) => ({ ...d }));
    const links: SimLink[] = data.links.map((d) => ({ ...d }));

    const simulation = d3
      .forceSimulation(nodes)
      .force(
        "link",
        d3
          .forceLink<SimNode, SimLink>(links)
          .id((d) => d.id)
          .distance(90)
      )
      .force("charge", d3.forceManyBody().strength(-240))
      .force("center", d3.forceCenter(width / 2, height / 2))
      .force("collision", d3.forceCollide().radius((d: any) => d.size + 14));

    // Render links
    const link = g
      .append("g")
      .selectAll("line")
      .data(links)
      .join("line")
      .attr("stroke", "#e2e8f0")
      .attr("stroke-width", 1.5);

    // Link labels
    const linkText = g
      .append("g")
      .selectAll("text")
      .data(links)
      .join("text")
      .attr("font-size", "9px")
      .attr("font-family", "ui-monospace, monospace")
      .attr("fill", "#94a3b8")
      .attr("text-anchor", "middle")
      .text((d) => d.relationship);

    // Render nodes
    const node = g
      .append("g")
      .selectAll("g")
      .data(nodes)
      .join("g")
      .attr("cursor", "pointer");

    const dragBehavior = d3
      .drag<any, SimNode>()
      .on("start", (event, d) => {
        if (!event.active) simulation.alphaTarget(0.3).restart();
        d.fx = d.x;
        d.fy = d.y;
      })
      .on("drag", (event, d) => {
        d.fx = event.x;
        d.fy = event.y;
      })
      .on("end", (event, d) => {
        if (!event.active) simulation.alphaTarget(0);
        d.fx = null;
        d.fy = null;
      });

    (node as any).call(dragBehavior);

    node
      .append("circle")
      .attr("r", (d) => d.size)
      .attr("fill", (d) => TYPE_COLORS[d.type]?.fill ?? "#f8fafc")
      .attr("stroke", (d) => TYPE_COLORS[d.type]?.stroke ?? "#64748b")
      .attr("stroke-width", 1.5)
      .on("click", (_event, d) => {
        setSelectedNode(d);
      });

    // Node text labels
    node
      .append("text")
      .attr("dy", (d) => d.size + 13)
      .attr("text-anchor", "middle")
      .attr("font-size", "11px")
      .attr("font-family", "system-ui, sans-serif")
      .attr("font-weight", "500")
      .attr("fill", "#1e293b")
      .text((d) => d.label);

    simulation.on("tick", () => {
      link
        .attr("x1", (d: any) => d.source.x)
        .attr("y1", (d: any) => d.source.y)
        .attr("x2", (d: any) => d.target.x)
        .attr("y2", (d: any) => d.target.y);

      linkText
        .attr("x", (d: any) => (d.source.x + d.target.x) / 2)
        .attr("y", (d: any) => (d.source.y + d.target.y) / 2);

      node.attr("transform", (d: any) => `translate(${d.x},${d.y})`);
    });

    return () => {
      simulation.stop();
    };
  }, [data]);

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-200 pb-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <h1 className="text-xl font-bold tracking-tight text-zinc-950">
              Knowledge Graph
            </h1>
            <span className="rounded bg-zinc-100 px-2 py-0.5 text-[11px] font-mono text-zinc-600">
              Entity Relationships
            </span>
          </div>
          <p className="text-sm text-zinc-500">
            Interactive map connecting people, projects, topics, and communities across your indexed internet.
          </p>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {Object.entries(TYPE_COLORS).map(([key, val]) => (
            <div key={key} className="flex items-center gap-1.5 font-mono text-[11px]">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: val.fill, border: `1.5px solid ${val.stroke}` }}
              />
              <span className="text-zinc-600">{val.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Canvas Area */}
      <div
        ref={containerRef}
        className="relative overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-subtle"
      >
        <svg ref={svgRef} className="w-full bg-white select-none" />

        {loading && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/80">
            <span className="text-xs text-zinc-500 font-mono">Building relationship graph...</span>
          </div>
        )}

        {!loading && (!data || data.nodes.length === 0) && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white px-6 text-center">
            <Share2 className="mb-3 h-7 w-7 text-zinc-300" />
            <p className="text-sm font-medium text-zinc-800">No graph entities indexed yet</p>
            <p className="mt-1 text-xs text-zinc-500 max-w-sm">
              Entity relationships between people, projects, topics, and communities will appear here once real documents are indexed.
            </p>
          </div>
        )}

        {/* Floating Inspector */}
        {selectedNode && (
          <div className="absolute bottom-4 left-4 z-20 w-72 rounded-xl border border-zinc-200 bg-white/95 p-4 shadow-elevated backdrop-blur text-xs animate-fade-in">
            <div className="flex items-start justify-between">
              <div>
                <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-mono uppercase text-zinc-600">
                  {selectedNode.type}
                </span>
                <h3 className="text-sm font-semibold text-zinc-950 mt-1">
                  {selectedNode.label}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNode(null)}
                className="text-zinc-400 hover:text-zinc-700"
              >
                ✕
              </button>
            </div>

            <div className="mt-3 flex items-center gap-2 pt-2 border-t border-zinc-100">
              <button
                type="button"
                onClick={() => onSearchTopic?.(selectedNode.label)}
                className="inline-flex items-center gap-1 rounded-lg bg-zinc-900 px-2.5 py-1 text-white font-medium hover:bg-zinc-800 transition"
              >
                <Search className="h-3 w-3" />
                <span>Search in Surf</span>
              </button>

              {selectedNode.url && (
                <a
                  href={selectedNode.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-zinc-200 p-1 text-zinc-500 hover:text-zinc-900"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
