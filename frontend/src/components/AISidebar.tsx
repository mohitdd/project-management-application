"use client";

import { type FormEvent } from "react";
import clsx from "clsx";

export type AIMessage = {
  role: "user" | "assistant";
  content: string;
};

type AISidebarProps = {
  messages: AIMessage[];
  inputValue: string;
  onInputChange: (value: string) => void;
  onSubmit: () => void;
  isSending: boolean;
  error: string | null;
};

export function AISidebar({
  messages,
  inputValue,
  onInputChange,
  onSubmit,
  isSending,
  error,
}: AISidebarProps) {
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!inputValue.trim() || isSending) {
      return;
    }
    onSubmit();
  };

  return (
    <aside className="h-fit w-full rounded-[28px] border border-[var(--stroke)] bg-white/85 p-5 shadow-[var(--shadow)] backdrop-blur lg:sticky lg:top-4 lg:max-w-[360px]">
      <div className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[var(--gray-text)]">
          AI assistant
        </p>
        <h2 className="mt-2 font-display text-2xl font-semibold text-[var(--navy-dark)]">Board copilot</h2>
      </div>

      <div
        data-testid="ai-messages"
        className="flex max-h-[420px] min-h-[220px] flex-col gap-3 overflow-y-auto rounded-2xl border border-[var(--stroke)] bg-[var(--surface)] p-3"
      >
        {messages.length === 0 ? (
          <p className="text-sm text-[var(--gray-text)]">
            Ask to create, edit, or move cards. I can update the board for you.
          </p>
        ) : (
          messages.map((message, index) => (
            <article
              key={`${message.role}-${index}`}
              className={clsx(
                "max-w-[92%] rounded-2xl px-3 py-2 text-sm leading-6",
                message.role === "user"
                  ? "self-end bg-[var(--primary-blue)] text-white"
                  : "self-start border border-[var(--stroke)] bg-white text-[var(--navy-dark)]"
              )}
            >
              {message.content}
            </article>
          ))
        )}
      </div>

      <form onSubmit={handleSubmit} className="mt-4 space-y-3">
        <label className="block text-sm font-semibold text-[var(--navy-dark)]" htmlFor="ai-chat-input">
          Prompt
        </label>
        <textarea
          id="ai-chat-input"
          value={inputValue}
          onChange={(event) => onInputChange(event.target.value)}
          placeholder="Example: Move card-2 to In Progress and rename it."
          rows={4}
          className="w-full resize-y rounded-2xl border border-[var(--stroke)] px-3 py-2 text-sm outline-none focus:border-[var(--primary-blue)]"
        />

        {error ? (
          <p data-testid="ai-error" className="text-sm font-semibold text-[var(--secondary-purple)]">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={isSending || !inputValue.trim()}
          className="w-full rounded-full bg-[var(--secondary-purple)] px-4 py-2 text-sm font-semibold uppercase tracking-[0.1em] text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSending ? "Sending..." : "Send"}
        </button>
      </form>
    </aside>
  );
}
