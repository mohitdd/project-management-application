"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { AISidebar, type AIMessage } from "@/components/AISidebar";
import { KanbanBoard } from "@/components/KanbanBoard";
import { apiUrl } from "@/lib/api";
import { type BoardData } from "@/lib/kanban";

type AuthState = "loading" | "authenticated" | "unauthenticated";

type AIChatResponse = {
  assistantMessage: string;
  applied: boolean;
  board?: BoardData;
};

const SAVE_DEBOUNCE_MS = 300;
const FETCH_TIMEOUT_MS = 30000;

function fetchWithTimeout(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  return fetch(input, { ...init, signal: controller.signal }).finally(() => clearTimeout(timeout));
}

export default function Home() {
  const [authState, setAuthState] = useState<AuthState>("loading");
  const [board, setBoard] = useState<BoardData | null>(null);
  const [boardStatus, setBoardStatus] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<AIMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [isSendingMessage, setIsSendingMessage] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [username, setUsername] = useState("user");
  const [password, setPassword] = useState("password");
  const [error, setError] = useState<string | null>(null);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);

  const boardRef = useRef<BoardData | null>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hasUnsavedChanges = useRef(false);
  const googleButtonRef = useRef<HTMLDivElement | null>(null);

  const loadBoard = useCallback(async () => {
    setBoardStatus("loading");
    setSaveError(null);

    try {
      const response = await fetchWithTimeout(apiUrl("/api/board"), {
        method: "GET",
        credentials: "include",
      });

      if (!response.ok) {
        throw new Error("Unable to load board");
      }

      const data = (await response.json()) as BoardData;
      setBoard(data);
      boardRef.current = data;
      setBoardStatus("ready");
    } catch {
      setBoardStatus("error");
    }
  }, []);

  useEffect(() => {
    const checkSession = async () => {
      try {
        const response = await fetchWithTimeout(apiUrl("/api/auth/me"), {
          method: "GET",
          credentials: "include",
        });
        if (response.ok) {
          setAuthState("authenticated");
          return;
        }
      } catch {
        // ignore and fall through
      }
      setAuthState("unauthenticated");
    };

    void checkSession();
  }, []);

  useEffect(() => {
    const envClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID?.trim();
    if (envClientId) {
      setGoogleClientId(envClientId);
      return;
    }

    const fetchConfig = async () => {
      try {
        const response = await fetchWithTimeout(apiUrl("/api/auth/config"), {
          method: "GET",
          credentials: "include",
        });
        if (response.ok) {
          const data = (await response.json()) as { googleClientId: string | null };
          setGoogleClientId(data.googleClientId);
        }
      } catch {
        // Google sign-in unavailable; dummy login still works
      }
    };

    void fetchConfig();
  }, []);

  const handleGoogleCallback = useCallback(async (response: GoogleCredentialResponse) => {
    setError(null);

    try {
      const res = await fetchWithTimeout(apiUrl("/api/auth/google"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ credential: response.credential }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { detail?: string };
        setError(data.detail ?? "Google sign-in failed");
        return;
      }

      setAuthState("authenticated");
    } catch {
      setError("Google sign-in failed");
    }
  }, []);

  useEffect(() => {
    if (authState !== "unauthenticated" || !googleClientId || !googleButtonRef.current) {
      return;
    }

    if (!window.google?.accounts?.id) {
      return;
    }

    window.google.accounts.id.initialize({
      client_id: googleClientId,
      callback: (response) => {
        void handleGoogleCallback(response);
      },
    });

    window.google.accounts.id.renderButton(googleButtonRef.current, {
      type: "standard",
      theme: "outline",
      size: "large",
      text: "signin_with",
      shape: "pill",
      width: 320,
    });
  }, [authState, googleClientId, handleGoogleCallback]);

  const handleLogin = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    const response = await fetchWithTimeout(apiUrl("/api/auth/login"), {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    if (!response.ok) {
      setError("Invalid credentials");
      setAuthState("unauthenticated");
      return;
    }

    setAuthState("authenticated");
  };

  const handleLogout = async () => {
    await fetchWithTimeout(apiUrl("/api/auth/logout"), {
      method: "POST",
      credentials: "include",
    });
    setBoard(null);
    boardRef.current = null;
    setBoardStatus("idle");
    setSaveError(null);
    setAuthState("unauthenticated");
  };

  const persistBoard = useCallback(async (boardToSave: BoardData) => {
    setIsSaving(true);
    setSaveError(null);
    hasUnsavedChanges.current = true;

    try {
      const response = await fetchWithTimeout(apiUrl("/api/board"), {
        method: "PUT",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(boardToSave),
      });

      if (!response.ok) {
        throw new Error("Unable to save board");
      }
      hasUnsavedChanges.current = false;
    } catch {
      setSaveError("Unable to save changes right now.");
    } finally {
      setIsSaving(false);
    }
  }, []);

  const handleBoardChange = useCallback((nextBoard: BoardData) => {
    setBoard(nextBoard);
    boardRef.current = nextBoard;
    hasUnsavedChanges.current = true;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      void persistBoard(nextBoard);
    }, SAVE_DEBOUNCE_MS);
  }, [persistBoard]);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (hasUnsavedChanges.current) {
        event.preventDefault();
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  useEffect(() => {
    if (authState === "authenticated") {
      void loadBoard();
      return;
    }

    setBoard(null);
    boardRef.current = null;
    setBoardStatus("idle");
    setIsSaving(false);
    setSaveError(null);
    setChatMessages([]);
    setChatInput("");
    setIsSendingMessage(false);
    setChatError(null);
  }, [authState, loadBoard]);

  const handleSendMessage = async () => {
    const prompt = chatInput.trim();
    if (!prompt || !boardRef.current) {
      return;
    }

    const nextMessages: AIMessage[] = [...chatMessages, { role: "user", content: prompt }];
    setChatMessages(nextMessages);
    setChatInput("");
    setIsSendingMessage(true);
    setChatError(null);

    try {
      const response = await fetchWithTimeout(apiUrl("/api/ai/chat"), {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: nextMessages,
          board: boardRef.current,
        }),
      });

      if (!response.ok) {
        throw new Error("Unable to send message");
      }

      const data = (await response.json()) as AIChatResponse;

      setChatMessages((previous) => [
        ...previous,
        { role: "assistant", content: data.assistantMessage },
      ]);

      if (data.applied && data.board) {
        setBoard(data.board);
        boardRef.current = data.board;
        setSaveError(null);
      }
    } catch {
      setChatError("AI chat is unavailable right now.");
    } finally {
      setIsSendingMessage(false);
    }
  };

  if (authState === "loading") {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-6">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
          Checking session...
        </p>
      </main>
    );
  }

  if (authState !== "authenticated") {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-6">
        <form
          onSubmit={handleLogin}
          className="w-full space-y-4 rounded-3xl border border-[var(--stroke)] bg-white p-8 shadow-[var(--shadow)]"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.35em] text-[var(--gray-text)]">
            Sign in
          </p>
          <h1 className="font-display text-3xl font-semibold text-[var(--navy-dark)]">
            Kanban Studio
          </h1>
          <p className="text-sm text-[var(--gray-text)]">
            Use <strong>user</strong> and <strong>password</strong>.
          </p>

          <label className="block text-sm font-semibold text-[var(--navy-dark)]">
            Username
            <input
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              className="mt-2 w-full rounded-xl border border-[var(--stroke)] px-3 py-2 outline-none focus:border-[var(--primary-blue)]"
              autoComplete="username"
            />
          </label>

          <label className="block text-sm font-semibold text-[var(--navy-dark)]">
            Password
            <input
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              type="password"
              className="mt-2 w-full rounded-xl border border-[var(--stroke)] px-3 py-2 outline-none focus:border-[var(--primary-blue)]"
              autoComplete="current-password"
            />
          </label>

          {error ? (
            <p className="text-sm font-semibold text-[var(--secondary-purple)]">{error}</p>
          ) : null}

          <button
            type="submit"
            className="w-full rounded-full bg-[var(--secondary-purple)] px-4 py-2 text-sm font-semibold uppercase tracking-[0.1em] text-white transition hover:brightness-110"
          >
            Sign in
          </button>

          {googleClientId ? (
            <>
              <div className="flex items-center gap-3">
                <div className="h-px flex-1 bg-[var(--stroke)]" />
                <span className="text-xs font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
                  or
                </span>
                <div className="h-px flex-1 bg-[var(--stroke)]" />
              </div>
              <div ref={googleButtonRef} className="flex justify-center" />
            </>
          ) : null}
        </form>
      </main>
    );
  }

  if (boardStatus === "error") {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-6">
        <div className="w-full space-y-4 rounded-3xl border border-[var(--stroke)] bg-white p-8 shadow-[var(--shadow)]">
          <p className="text-sm font-semibold text-[var(--secondary-purple)]">
            Unable to load board right now.
          </p>
          <button
            type="button"
            onClick={() => {
              void loadBoard();
            }}
            className="w-full rounded-full bg-[var(--secondary-purple)] px-4 py-2 text-sm font-semibold uppercase tracking-[0.1em] text-white transition hover:brightness-110"
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  if (boardStatus === "loading" || boardStatus === "idle" || !board) {
    return (
      <main className="mx-auto flex min-h-screen max-w-lg items-center justify-center px-6">
        <p className="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--gray-text)]">
          Loading board...
        </p>
      </main>
    );
  }

  return (
    <>
      <div className="mx-auto flex w-full max-w-[1500px] justify-end px-6 pt-4">
        <button
          type="button"
          onClick={handleLogout}
          className="rounded-full border border-[var(--stroke)] bg-white px-4 py-2 text-xs font-semibold uppercase tracking-[0.15em] text-[var(--navy-dark)] transition hover:border-[var(--primary-blue)]"
        >
          Log out
        </button>
      </div>
      <div className="mx-auto flex w-full max-w-[1900px] flex-col gap-6 px-6 pb-10 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1">
          <KanbanBoard
            board={board}
            onBoardChange={handleBoardChange}
            isSaving={isSaving}
            saveError={saveError}
          />
        </div>
        <AISidebar
          messages={chatMessages}
          inputValue={chatInput}
          onInputChange={setChatInput}
          onSubmit={() => {
            void handleSendMessage();
          }}
          isSending={isSendingMessage}
          error={chatError}
        />
      </div>
    </>
  );
}
