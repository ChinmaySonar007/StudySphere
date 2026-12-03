"use client";

import React from "react";
import { Bot, User, FileText, BookmarkPlus } from "lucide-react";

export interface Citation {
  id: number;
  page?: number | null;
  content: string;
  snippet?: string | null;
  document_id?: string | null;
  document_name?: string | null;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  citations?: Citation[];
}

interface MessageProps {
  message: ChatMessage;
  onSelectCitation?: (citation: Citation) => void;
  onSaveAsNote?: (content: string) => void;
}

function renderInlineFormatting(
  text: string,
  citationMap: Map<number, Citation>,
  onSelectCitation?: (citation: Citation) => void
): React.ReactNode[] {
  const tokenRegex = /(\*\*[^*]+\*\*|\[\s*\d+(?:\s*,\s*\d+)*\s*\])/g;
  const parts = text.split(tokenRegex);

  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong
          key={`b-${idx}`}
          className="font-semibold text-slate-900 dark:text-zinc-50"
        >
          {part.slice(2, -2)}
        </strong>
      );
    }

    const citMatch = part.match(/^\[\s*(\d+(?:\s*,\s*\d+)*)\s*\]$/);
    if (citMatch) {
      const nums = citMatch[1]
        .split(",")
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => !Number.isNaN(n));

      const validBadges = nums.filter((n) => citationMap.has(n));
      if (validBadges.length > 0) {
        return (
          <span
            key={`cg-${idx}`}
            className="inline-flex items-center gap-0.5 mx-0.5 align-baseline"
          >
            {validBadges.map((num) => {
              const citation = citationMap.get(num)!;
              return (
                <button
                  key={`cit-${idx}-${num}`}
                  type="button"
                  onClick={() => onSelectCitation?.(citation)}
                  aria-label={`Inspect citation ${num}: ${citation.document_name || "Source"} page ${citation.page ?? "?"}`}
                  title={`${citation.document_name || "Source"} • Page ${citation.page ?? "?"}`}
                  className="inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-zinc-700 bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 hover:border-indigo-500 hover:bg-indigo-600 hover:text-white transition-colors cursor-pointer"
                >
                  {num}
                </button>
              );
            })}
          </span>
        );
      }
    }

    return <React.Fragment key={`t-${idx}`}>{part}</React.Fragment>;
  });
}

function parseTableRow(rowLine: string): string[] {
  return rowLine
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

function isSeparatorRow(rowLine: string): boolean {
  const cells = parseTableRow(rowLine);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function renderRichMessage(
  content: string,
  citations: Citation[] = [],
  onSelectCitation?: (citation: Citation) => void
) {
  const citationMap = new Map<number, Citation>();
  citations.forEach((c, idx) => {
    const cid = c.id || idx + 1;
    citationMap.set(cid, { ...c, id: cid });
  });

  const lines = content.split("\n");
  const elements: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (
      trimmed.startsWith("|") &&
      i + 1 < lines.length &&
      lines[i + 1].trim().startsWith("|") &&
      isSeparatorRow(lines[i + 1])
    ) {
      const headers = parseTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        rows.push(parseTableRow(lines[i]));
        i += 1;
      }

      elements.push(
        <div
          key={`tbl-${i}`}
          className="my-2 overflow-x-auto rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#131314]"
        >
          <table className="w-full border-collapse text-left text-xs">
            <thead className="bg-slate-50 dark:bg-zinc-900 border-b border-slate-200 dark:border-zinc-800">
              <tr>
                {headers.map((h, hIdx) => (
                  <th
                    key={`th-${hIdx}`}
                    className="px-3 py-2 font-semibold text-slate-900 dark:text-zinc-100"
                  >
                    {renderInlineFormatting(h, citationMap, onSelectCitation)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-zinc-800">
              {rows.map((row, rIdx) => (
                <tr key={`tr-${rIdx}`}>
                  {row.map((cell, cIdx) => (
                    <td
                      key={`td-${rIdx}-${cIdx}`}
                      className="px-3 py-2 text-slate-700 dark:text-zinc-300 align-top"
                    >
                      {renderInlineFormatting(cell, citationMap, onSelectCitation)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    if (!trimmed) {
      elements.push(<div key={`sp-${i}`} className="h-1" />);
    } else if (trimmed.startsWith("### ")) {
      elements.push(
        <h4
          key={`h3-${i}`}
          className="pt-2 text-sm font-semibold text-slate-900 dark:text-zinc-50"
        >
          {renderInlineFormatting(trimmed.slice(4), citationMap, onSelectCitation)}
        </h4>
      );
    } else if (trimmed.startsWith("## ")) {
      elements.push(
        <h3
          key={`h2-${i}`}
          className="pt-2 text-base font-semibold text-slate-900 dark:text-zinc-50"
        >
          {renderInlineFormatting(trimmed.slice(3), citationMap, onSelectCitation)}
        </h3>
      );
    } else if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
      elements.push(
        <div key={`li-${i}`} className="flex items-start gap-2 pl-1">
          <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400 dark:bg-zinc-500" />
          <div className="flex-1">
            {renderInlineFormatting(trimmed.slice(2), citationMap, onSelectCitation)}
          </div>
        </div>
      );
    } else if (trimmed === "---") {
      elements.push(
        <hr key={`hr-${i}`} className="my-2 border-slate-200 dark:border-zinc-800" />
      );
    } else {
      elements.push(
        <p key={`p-${i}`}>
          {renderInlineFormatting(line, citationMap, onSelectCitation)}
        </p>
      );
    }

    i += 1;
  }

  return (
    <div className="space-y-1.5 text-sm leading-relaxed text-slate-800 dark:text-zinc-200">
      {elements}
    </div>
  );
}

export default function Message({
  message,
  onSelectCitation,
  onSaveAsNote,
}: MessageProps) {
  const isUser = message.role === "user";
  const citations = message.citations || [];

  return (
    <div
      className={`flex gap-3 p-4 rounded-2xl border transition-colors ${
        isUser
          ? "border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] ml-6 sm:ml-14"
          : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-[#1e1f20] mr-2 sm:mr-6"
      }`}
    >
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
          isUser
            ? "border-slate-800 bg-slate-900 text-white dark:border-zinc-700 dark:bg-zinc-800"
            : "border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] text-indigo-600 dark:text-indigo-400"
        }`}
      >
        {isUser ? <User size={15} /> : <Bot size={15} />}
      </div>

      <div className="flex-1 space-y-2.5 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
            {isUser ? "You" : "StudySphere"}
          </span>
          <div className="flex items-center gap-2">
            {!isUser && onSaveAsNote && (
              <button
                type="button"
                onClick={() => onSaveAsNote(message.content)}
                title="Save response to Studio Notes"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-zinc-700 bg-[#f9fafb] dark:bg-[#131314] px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:border-slate-400 dark:hover:border-zinc-500 transition-colors cursor-pointer"
              >
                <BookmarkPlus size={12} aria-hidden="true" />
                <span>Pin to Note</span>
              </button>
            )}
            <span className="text-[11px] text-slate-400 dark:text-zinc-500">
              {message.createdAt}
            </span>
          </div>
        </div>

        <div className="max-w-none">
          {isUser ? (
            <p className="text-sm text-slate-800 dark:text-zinc-200 whitespace-pre-wrap leading-relaxed">
              {message.content}
            </p>
          ) : (
            renderRichMessage(message.content, citations, onSelectCitation)
          )}
        </div>

        {!isUser && citations.length > 0 && (
          <div className="pt-2.5 border-t border-slate-100 dark:border-zinc-800">
            <p className="text-[11px] font-medium text-slate-400 dark:text-zinc-500 mb-1.5">
              Sources ({citations.length})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {citations.map((cit, idx) => {
                const cid = cit.id || idx + 1;
                return (
                  <button
                    key={`${cid}-${idx}`}
                    type="button"
                    onClick={() => onSelectCitation?.({ ...cit, id: cid })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-2.5 py-1 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors cursor-pointer"
                  >
                    <span className="flex h-4 w-4 items-center justify-center rounded bg-slate-200 dark:bg-zinc-800 text-[10px] font-semibold text-slate-800 dark:text-zinc-200">
                      {cid}
                    </span>
                    <FileText size={12} className="text-slate-400 shrink-0" aria-hidden="true" />
                    <span className="max-w-[140px] truncate">
                      {cit.document_name || "Source"}
                    </span>
                    {cit.page != null && (
                      <span className="text-[10px] text-slate-400 dark:text-zinc-500">
                        p.{cit.page}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
