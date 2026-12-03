"use client";

import { useState, useEffect, useCallback } from "react";
import ReactFlow, {
  Node,
  Edge,
  Background,
  useNodesState,
  useEdgesState,
  addEdge,
  Connection,
  ReactFlowProvider,
  useReactFlow,
} from "reactflow";
import "reactflow/dist/style.css";
import { api } from "@/lib/api";
import { getToken } from "@/lib/auth";
import {
  GitFork,
  Sparkles,
  Trash2,
  ArrowLeft,
  Loader2,
  X,
  Save,
  BookOpen,
  FileText,
  ZoomIn,
  ZoomOut,
  Maximize2,
  ChevronsDownUp,
  ChevronsUpDown,
  ExternalLink,
} from "lucide-react";
import { useRouter } from "next/navigation";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

function CanvasToolbar({
  collapsed,
  onToggleCollapse,
}: {
  collapsed: boolean;
  onToggleCollapse: () => void;
}) {
  const { zoomIn, zoomOut, fitView } = useReactFlow();

  return (
    <div className="absolute bottom-4 left-4 z-10 flex items-center gap-1 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white/95 dark:bg-[#1e1f20]/95 p-1.5 shadow-lg backdrop-blur-md">
      <button
        type="button"
        onClick={() => zoomIn({ duration: 200 })}
        title="Zoom In"
        className="rounded-xl p-2 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100 transition cursor-pointer"
      >
        <ZoomIn size={16} />
      </button>
      <button
        type="button"
        onClick={() => zoomOut({ duration: 200 })}
        title="Zoom Out"
        className="rounded-xl p-2 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100 transition cursor-pointer"
      >
        <ZoomOut size={16} />
      </button>
      <button
        type="button"
        onClick={() => fitView({ padding: 0.2, duration: 250 })}
        title="Fit to Screen"
        className="rounded-xl p-2 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-900 dark:hover:text-zinc-100 transition cursor-pointer"
      >
        <Maximize2 size={16} />
      </button>
      <div className="mx-1 h-5 w-px bg-slate-200 dark:bg-zinc-700" />
      <button
        type="button"
        onClick={onToggleCollapse}
        className="inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-indigo-50 dark:hover:bg-zinc-800 hover:text-indigo-700 dark:hover:text-indigo-400 transition cursor-pointer"
      >
        {collapsed ? <ChevronsUpDown size={14} /> : <ChevronsDownUp size={14} />}
        <span>{collapsed ? "Expand All" : "Collapse Subtrees"}</span>
      </button>
    </div>
  );
}

interface DocumentItem {
  id: number;
  original_filename: string;
  status: string;
}

interface MindmapItem {
  id: number;
  user_id: number;
  document_id?: number | null;
  title: string;
  nodes_json: string;
  created_at: string;
  updated_at: string;
}

export default function MindmapsPage() {
  const router = useRouter();
  const [mindmaps, setMindmaps] = useState<MindmapItem[]>([]);
  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Canvas View State
  const [activeMindmap, setActiveMindmap] = useState<MindmapItem | null>(null);
  const [selectedNode, setSelectedNode] = useState<Node | null>(null);
  const [nodes, setNodes, onNodesChange] = useNodesState([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState([]);
  const [saving, setSaving] = useState(false);
  const [subtreesCollapsed, setSubtreesCollapsed] = useState(false);
  const [pdfModalPage, setPdfModalPage] = useState<number | null>(null);

  // AI Modal
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [aiDocId, setAiDocId] = useState<number | null>(null);
  const [aiTopic, setAiTopic] = useState("");
  const [generatingAi, setGeneratingAi] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      setLoading(true);
      const [mapsRes, docsRes] = await Promise.all([
        api.get<MindmapItem[]>("/mindmaps/"),
        api.get<DocumentItem[]>("/documents/"),
      ]);
      setMindmaps(mapsRes || []);
      setDocuments(docsRes || []);
    } catch (err) {
      console.error("Failed to load mindmaps:", err);
    } finally {
      setLoading(false);
    }
  }

  const onConnect = useCallback(
    (params: Edge | Connection) => setEdges((eds) => addEdge(params, eds)),
    [setEdges]
  );

  const openMindmapCanvas = (mapItem: MindmapItem) => {
    setActiveMindmap(mapItem);
    setSelectedNode(null);
    setSubtreesCollapsed(false);
    setPdfModalPage(null);
    try {
      const parsed = JSON.parse(mapItem.nodes_json || "{}");
      setNodes(parsed.nodes || []);
      setEdges(parsed.edges || []);
    } catch (err) {
      console.error("Failed to parse mindmap nodes:", err);
      setNodes([]);
      setEdges([]);
    }
  };

  const handleSaveCanvas = async () => {
    if (!activeMindmap) return;
    try {
      setSaving(true);
      const graphData = JSON.stringify({ nodes, edges });
      const updated = await api.put<MindmapItem>(`/mindmaps/${activeMindmap.id}`, {
        nodes_json: graphData,
      });
      setMindmaps((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    } catch (err: any) {
      alert(err.message || "Failed to save mindmap changes.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteMindmap = async (id: number) => {
    if (!confirm("Are you sure you want to delete this mindmap?")) return;
    try {
      await api.delete(`/mindmaps/${id}`);
      setMindmaps((prev) => prev.filter((m) => m.id !== id));
      if (activeMindmap?.id === id) setActiveMindmap(null);
    } catch (err: any) {
      alert(err.message || "Failed to delete mindmap.");
    }
  };

  const handleGenerateAiMindmap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiDocId && !aiTopic.trim()) return;

    try {
      setGeneratingAi(true);
      const generated = await api.post<MindmapItem>("/mindmaps/generate", {
        document_id: aiDocId,
        topic: aiTopic.trim() || undefined,
      });
      setMindmaps((prev) => [generated, ...prev]);
      setIsAiModalOpen(false);
      setAiTopic("");
      openMindmapCanvas(generated);
    } catch (err: any) {
      alert(err.message || "Failed to generate mindmap.");
    } finally {
      setGeneratingAi(false);
    }
  };

  const handleToggleCollapseSubtrees = () => {
    const nextCollapsed = !subtreesCollapsed;
    setSubtreesCollapsed(nextCollapsed);

    const hiddenIds = new Set(
      nodes.filter((n) => (n.data?.level ?? 0) >= 2).map((n) => n.id)
    );

    setNodes((prev) =>
      prev.map((n) => ({
        ...n,
        hidden: nextCollapsed ? hiddenIds.has(n.id) : false,
      }))
    );
    setEdges((prev) =>
      prev.map((e) => ({
        ...e,
        hidden: nextCollapsed ? hiddenIds.has(e.target) || hiddenIds.has(e.source) : false,
      }))
    );
  };

  const parsePageNumber = (citationStr?: string): number => {
    if (!citationStr) return 1;
    const match = citationStr.match(/\d+/);
    return match ? parseInt(match[0], 10) : 1;
  };

  // Canvas View Mode
  if (activeMindmap) {
    const rootNode = nodes.find((n) => n.id === "root" || n.data?.level === 0);
    const sourceSubtitle =
      rootNode?.data?.subtitle ||
      documents.find((d) => d.id === activeMindmap.document_id)?.original_filename;
    const targetDocId =
      selectedNode?.data?.document_id || activeMindmap.document_id;
    const authToken = getToken();

    return (
      <div className="flex flex-col h-[calc(100vh-6rem)] max-w-7xl mx-auto px-4 py-4 space-y-4">
        {/* Top Header */}
        <div className="flex items-center justify-between bg-white dark:bg-[#1e1f20] p-4 rounded-2xl border border-slate-200 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setActiveMindmap(null)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <ArrowLeft size={16} />
              <span>Back</span>
            </button>

            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg font-bold text-slate-900 dark:text-zinc-100">{activeMindmap.title}</h1>
                {sourceSubtitle && (
                  <span className="rounded-full bg-slate-100 dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 px-2.5 py-0.5 text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                    {sourceSubtitle}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Interactive concept tree • Click any node to inspect details &amp; jump to source page
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={handleSaveCanvas}
              disabled={saving}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
            >
              {saving ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Save size={14} />
              )}
              <span>Save Map</span>
            </button>

            <button
              onClick={() => handleDeleteMindmap(activeMindmap.id)}
              className="p-2 rounded-xl text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>

        {/* ReactFlow Interactive Canvas + Node Inspector Drawer */}
        <div className="flex-1 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-slate-50 dark:bg-[#131314] overflow-hidden relative flex">
          <div className="flex-1 h-full relative">
            <ReactFlowProvider>
              <ReactFlow
                nodes={nodes}
                edges={edges}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onNodeClick={(_, node) => setSelectedNode(node)}
                fitView
              >
                <Background gap={16} color="#64748b" />
                <CanvasToolbar
                  collapsed={subtreesCollapsed}
                  onToggleCollapse={handleToggleCollapseSubtrees}
                />
              </ReactFlow>
            </ReactFlowProvider>
          </div>

          {selectedNode && (
            <aside className="w-80 shrink-0 border-l border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-5 flex flex-col justify-between z-10">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-zinc-800 pb-3">
                  <div>
                    <span className="inline-flex items-center rounded-md bg-indigo-50 dark:bg-indigo-950/50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-900">
                      {selectedNode.data?.level === 0
                        ? "Root Subject"
                        : selectedNode.data?.level === 1
                        ? "Core Pillar"
                        : selectedNode.data?.category || "Concept Node"}
                    </span>
                    <h3 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {selectedNode.data?.label}
                    </h3>
                    {selectedNode.data?.subtitle && (
                      <p className="mt-0.5 text-[11px] text-slate-400 dark:text-zinc-500">
                        Source: {selectedNode.data.subtitle}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedNode(null)}
                    className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
                  >
                    <X size={16} />
                  </button>
                </div>

                {selectedNode.data?.citation && (
                  <button
                    type="button"
                    onClick={() => {
                      if (targetDocId) {
                        setPdfModalPage(parsePageNumber(selectedNode.data.citation));
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950/40 px-3 py-1.5 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-600 hover:text-white transition cursor-pointer"
                  >
                    <FileText size={13} />
                    <span>Jump to Page {parsePageNumber(selectedNode.data.citation)}</span>
                    <ExternalLink size={12} />
                  </button>
                )}

                <div className="rounded-xl border border-slate-100 dark:border-zinc-800 bg-slate-50/80 dark:bg-[#131314] p-3.5 text-xs leading-relaxed text-slate-700 dark:text-zinc-300">
                  {selectedNode.data?.details
                    ? selectedNode.data.details
                    : "Click a concept or leaf node to view its grounded explanation and source page citation."}
                </div>
              </div>

              <button
                type="button"
                onClick={() => router.push("/dashboard/notebook")}
                className="mt-4 w-full flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
              >
                <BookOpen size={14} />
                <span>Explore in Notebook Studio</span>
              </button>
            </aside>
          )}
        </div>

        {/* Source PDF Page-Jump Modal */}
        {pdfModalPage !== null && targetDocId && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4"
            onClick={() => setPdfModalPage(null)}
          >
            <div
              className="flex flex-col w-full max-w-5xl h-[85vh] rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] shadow-2xl overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-zinc-800 px-5 py-3 bg-slate-50 dark:bg-[#131314]">
                <div className="flex items-center gap-2.5">
                  <FileText size={16} className="text-indigo-600 dark:text-indigo-400" />
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                      {sourceSubtitle || "Source Document"} — Page {pdfModalPage}
                    </h3>
                    {selectedNode?.data?.label && (
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        Cited by: {selectedNode.data.label}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPdfModalPage(null)}
                  className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-200 dark:hover:bg-zinc-800 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="flex-1 bg-slate-100 dark:bg-zinc-900">
                <iframe
                  title="Source Document Viewer"
                  src={`${API_BASE_URL}/documents/${targetDocId}/file?token=${encodeURIComponent(
                    authToken || ""
                  )}#page=${pdfModalPage}`}
                  className="w-full h-full border-0"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Dashboard List View
  return (
    <div className="space-y-8 max-w-7xl mx-auto px-4 sm:px-6 py-6">
      {/* Banner */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-3xl bg-gradient-to-r from-sky-600 via-indigo-600 to-purple-700 p-8 text-white shadow-xl">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-sky-100 backdrop-blur-md">
            <GitFork size={14} className="text-yellow-300" />
            <span>Visual Learning & Mindmapping</span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight">Mind Maps</h1>
          <p className="text-sky-100 text-sm max-w-xl">
            Visualize relationships between topics, explore branch hierarchies, and construct AI concept maps from study materials.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            onClick={() => setIsAiModalOpen(true)}
            className="flex items-center gap-2 rounded-2xl bg-white/20 hover:bg-white/30 backdrop-blur-md px-5 py-3 text-sm font-semibold transition border border-white/20 shadow-md"
          >
            <Sparkles size={18} className="text-yellow-300" />
            <span>AI Mindmap Generator</span>
          </button>
        </div>
      </div>

      {/* Mindmap Cards Grid */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-sky-600 dark:text-sky-400" />
        </div>
      ) : mindmaps.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 text-center rounded-2xl border border-dashed border-slate-300 dark:border-zinc-700 bg-slate-50/50 dark:bg-[#1e1f20]/50 p-8">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 mb-4">
            <GitFork size={28} />
          </div>
          <h3 className="text-lg font-bold text-slate-800 dark:text-zinc-100">No Mindmaps Created</h3>
          <p className="text-sm text-slate-500 dark:text-zinc-400 mt-1 max-w-md">
            Generate an interactive visual mindmap outline from any uploaded document.
          </p>
          <button
            onClick={() => setIsAiModalOpen(true)}
            className="mt-6 flex items-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-sky-700 transition cursor-pointer"
          >
            <Sparkles size={14} />
            <span>Generate Mindmap with AI</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {mindmaps.map((mapItem) => (
            <div
              key={mapItem.id}
              onClick={() => openMindmapCanvas(mapItem)}
              className="group flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
            >
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400 group-hover:bg-sky-600 group-hover:text-white transition">
                    <GitFork size={20} />
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteMindmap(mapItem.id);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>

                <h3 className="text-lg font-bold text-slate-900 dark:text-zinc-100 line-clamp-1 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition">
                  {mapItem.title}
                </h3>

                <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
                  Interactive Node Visualizer Map
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-zinc-800 flex items-center justify-between text-xs text-slate-400 dark:text-zinc-500">
                <span>Created {new Date(mapItem.created_at).toLocaleDateString()}</span>
                <span className="font-bold text-sky-600 dark:text-sky-400 group-hover:underline">Open Canvas &rarr;</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* AI Mindmap Generator Modal */}
      {isAiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] p-6 shadow-2xl space-y-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-4">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-sky-50 dark:bg-sky-950/50 text-sky-600 dark:text-sky-400">
                  <Sparkles size={20} />
                </div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-zinc-100">AI Mindmap Generator</h2>
              </div>
              <button
                onClick={() => setIsAiModalOpen(false)}
                className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-zinc-800 hover:text-slate-600 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleGenerateAiMindmap} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Enter Subject or Topic (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Quantum Mechanics, Photosynthesis, Machine Learning..."
                  value={aiTopic}
                  onChange={(e) => setAiTopic(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-4 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:ring-2 focus:ring-sky-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-zinc-300 mb-1">
                  Select Source Document (Optional)
                </label>
                {documents.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-zinc-400 bg-slate-50 dark:bg-[#131314] p-3 rounded-xl border border-slate-200 dark:border-zinc-800">
                    No documents uploaded. You can enter a topic above or upload a document first.
                  </p>
                ) : (
                  <select
                    value={aiDocId || ""}
                    onChange={(e) => setAiDocId(e.target.value ? Number(e.target.value) : null)}
                    className="w-full rounded-xl border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-4 py-2.5 text-sm text-slate-900 dark:text-zinc-100 focus:ring-2 focus:ring-sky-500 focus:outline-none"
                  >
                    <option value="">Select a document (optional)...</option>
                    {documents.map((doc) => (
                      <option key={doc.id} value={doc.id}>
                        {doc.original_filename} ({doc.status})
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-zinc-800">
                <button
                  type="button"
                  onClick={() => setIsAiModalOpen(false)}
                  className="px-5 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={generatingAi || (!aiDocId && !aiTopic.trim())}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                >
                  {generatingAi ? (
                    <>
                      <Loader2 size={15} className="animate-spin" />
                      <span>Building Concept Map...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles size={15} />
                      <span>Build Mindmap</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
