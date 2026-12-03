"use client";

import { useState, useRef, useEffect } from "react";
import { Send, Loader2, Sparkles } from "lucide-react";

interface ChatInputProps {
  onSend: (query: string) => void;
  loading: boolean;
  disabled?: boolean;
}

export default function ChatInput({ onSend, loading, disabled }: ChatInputProps) {
  const [input, setInput] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 140)}px`;
    }
  }, [input]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || loading || disabled) return;
    onSend(input.trim());
    setInput("");
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit(e);
    }
  };

  const quickPrompts = [
    "Summarize the key points of this document.",
    "What are the main concepts covered?",
    "Generate 3 practice questions with answers.",
  ];

  return (
    <div className="space-y-2.5">
      {/* Quick Prompts suggestions */}
      <div className="flex flex-wrap gap-1.5">
        {quickPrompts.map((prompt, idx) => (
          <button
            key={idx}
            type="button"
            onClick={() => onSend(prompt)}
            disabled={loading || disabled}
            className="flex items-center gap-1.5 rounded-full border border-slate-200 dark:border-zinc-800 bg-[#f9fafb] dark:bg-[#131314] px-3 py-1 text-xs font-medium text-slate-700 dark:text-zinc-300 hover:border-slate-400 dark:hover:border-zinc-600 transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Sparkles size={11} className="text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            <span>{prompt}</span>
          </button>
        ))}
      </div>

      {/* Main input form */}
      <form onSubmit={handleSubmit} className="relative flex items-center">
        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          aria-label="Ask a question about your uploaded sources"
          placeholder="Ask a question about your uploaded sources..."
          disabled={loading || disabled}
          className="w-full resize-none rounded-2xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#131314] py-3 pl-4 pr-12 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-indigo-500 dark:focus:border-indigo-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 transition-colors disabled:opacity-60"
        />

        <button
          type="submit"
          aria-label="Send question"
          disabled={!input.trim() || loading || disabled}
          className="absolute right-2 flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-700 transition-colors disabled:opacity-40 disabled:hover:bg-indigo-600 cursor-pointer"
        >
          {loading ? (
            <Loader2 className="h-4 w-4 animate-spin text-white" />
          ) : (
            <Send size={15} />
          )}
        </button>
      </form>
    </div>
  );
}
