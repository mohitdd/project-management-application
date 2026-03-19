import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { initialData } from "@/lib/kanban";

vi.mock("@/components/KanbanBoard", () => ({
  KanbanBoard: ({ board }: { board: typeof initialData }) => (
    <div data-testid="board">{board.columns.length}</div>
  ),
}));

describe("Home page auth + board state", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("shows login when session is not authenticated", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/api/auth/me")) {
        return new Response(JSON.stringify({ detail: "Not authenticated" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (String(input).endsWith("/api/auth/config")) {
        return new Response(JSON.stringify({ googleClientId: null }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(null, { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<Home />);

    expect(await screen.findByRole("button", { name: /sign in/i })).toBeVisible();
  });

  it("logs in and loads board from backend", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/auth/me") && method === "GET") {
        return new Response(JSON.stringify({ detail: "Not authenticated" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/api/auth/login") && method === "POST") {
        return new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/api/board") && method === "GET") {
        return new Response(JSON.stringify(initialData), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/api/board") && method === "PUT") {
        return new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/api/ai/chat") && method === "POST") {
        return new Response(
          JSON.stringify({
            assistantMessage: "No board update needed.",
            applied: false,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      if (url.endsWith("/api/auth/config")) {
        return new Response(JSON.stringify({ googleClientId: null }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(null, { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<Home />);

    await userEvent.click(await screen.findByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByTestId("board")).toBeVisible();
    });

    expect(screen.getByRole("heading", { name: /board copilot/i })).toBeVisible();
  });

  it("sends chat prompt and applies updated board when AI returns applied=true", async () => {
    const updatedBoard = {
      ...initialData,
      cards: {
        ...initialData.cards,
        "card-1": {
          ...initialData.cards["card-1"],
          title: "AI title",
        },
      },
    };

    const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = init?.method ?? "GET";

      if (url.endsWith("/api/auth/me") && method === "GET") {
        return new Response(JSON.stringify({ detail: "Not authenticated" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/api/auth/login") && method === "POST") {
        return new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/api/board") && method === "GET") {
        return new Response(JSON.stringify(initialData), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/api/board") && method === "PUT") {
        return new Response(JSON.stringify({ status: "ok" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.endsWith("/api/ai/chat") && method === "POST") {
        return new Response(
          JSON.stringify({
            assistantMessage: "Done. Applied update.",
            applied: true,
            board: updatedBoard,
          }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }
        );
      }

      if (url.endsWith("/api/auth/config")) {
        return new Response(JSON.stringify({ googleClientId: null }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      return new Response(null, { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<Home />);

    await userEvent.click(await screen.findByRole("button", { name: /sign in/i }));
    await waitFor(() => {
      expect(screen.getByTestId("board")).toBeVisible();
    });

    await userEvent.type(screen.getByLabelText("Prompt"), "Update this board");
    await userEvent.click(screen.getByRole("button", { name: /^send$/i }));

    await waitFor(() => {
      expect(screen.getByText("Done. Applied update.")).toBeVisible();
    });

    expect(screen.getByTestId("board")).toHaveTextContent(String(updatedBoard.columns.length));
  });

  it("shows Google divider when config returns a client ID", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/api/auth/me")) {
        return new Response(JSON.stringify({ detail: "Not authenticated" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (String(input).endsWith("/api/auth/config")) {
        return new Response(JSON.stringify({ googleClientId: "test-client-id.apps.googleusercontent.com" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(null, { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<Home />);

    await waitFor(() => {
      expect(screen.getByText("or")).toBeVisible();
    });
  });

  it("hides Google divider when config returns null client ID", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/api/auth/me")) {
        return new Response(JSON.stringify({ detail: "Not authenticated" }), {
          status: 401,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (String(input).endsWith("/api/auth/config")) {
        return new Response(JSON.stringify({ googleClientId: null }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(null, { status: 404 });
    });

    vi.stubGlobal("fetch", fetchMock);

    render(<Home />);

    await screen.findByRole("button", { name: /sign in/i });
    expect(screen.queryByText("or")).not.toBeInTheDocument();
  });
});
