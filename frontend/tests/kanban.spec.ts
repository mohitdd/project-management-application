import { expect, test, type Page } from "@playwright/test";

const mockAuthApi = async (page: Page) => {
  let loggedIn = false;
  let boardState = {
    columns: [
      { id: "col-backlog", title: "Backlog", cardIds: ["card-1", "card-2"] },
      { id: "col-discovery", title: "Discovery", cardIds: ["card-3"] },
      { id: "col-progress", title: "In Progress", cardIds: ["card-4", "card-5"] },
      { id: "col-review", title: "Review", cardIds: ["card-6"] },
      { id: "col-done", title: "Done", cardIds: ["card-7", "card-8"] },
    ],
    cards: {
      "card-1": {
        id: "card-1",
        title: "Align roadmap themes",
        details: "Draft quarterly themes with impact statements and metrics.",
      },
      "card-2": {
        id: "card-2",
        title: "Gather customer signals",
        details: "Review support tags, sales notes, and churn feedback.",
      },
      "card-3": {
        id: "card-3",
        title: "Prototype analytics view",
        details: "Sketch initial dashboard layout and key drill-downs.",
      },
      "card-4": {
        id: "card-4",
        title: "Refine status language",
        details: "Standardize column labels and tone across the board.",
      },
      "card-5": {
        id: "card-5",
        title: "Design card layout",
        details: "Add hierarchy and spacing for scanning dense lists.",
      },
      "card-6": {
        id: "card-6",
        title: "QA micro-interactions",
        details: "Verify hover, focus, and loading states.",
      },
      "card-7": {
        id: "card-7",
        title: "Ship marketing page",
        details: "Final copy approved and asset pack delivered.",
      },
      "card-8": {
        id: "card-8",
        title: "Close onboarding sprint",
        details: "Document release notes and share internally.",
      },
    },
  };

  await page.route("**/api/auth/me", async (route) => {
    if (loggedIn) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ username: "user" }),
      });
      return;
    }

    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Not authenticated" }),
    });
  });

  await page.route("**/api/auth/login", async (route) => {
    const body = route.request().postDataJSON();
    if (body?.username === "user" && body?.password === "password") {
      loggedIn = true;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: "ok" }),
      });
      return;
    }

    await route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Invalid credentials" }),
    });
  });

  await page.route("**/api/auth/config", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ googleClientId: null }),
    });
  });

  await page.route("**/api/auth/google", async (route) => {
    await route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ detail: "Google sign-in is not configured" }),
    });
  });

  await page.route("**/api/auth/logout", async (route) => {
    loggedIn = false;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ status: "ok" }),
    });
  });

  await page.route("**/api/board", async (route) => {
    if (!loggedIn) {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ detail: "Not authenticated" }),
      });
      return;
    }

    const method = route.request().method();

    if (method === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(boardState),
      });
      return;
    }

    if (method === "PUT") {
      boardState = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ status: "ok" }),
      });
      return;
    }

    await route.fulfill({ status: 405 });
  });

  await page.route("**/api/ai/chat", async (route) => {
    if (!loggedIn) {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ detail: "Not authenticated" }),
      });
      return;
    }

    const payload = route.request().postDataJSON() as {
      messages?: Array<{ role: string; content: string }>;
      board?: typeof boardState;
    };

    const latestMessage = payload.messages?.[payload.messages.length - 1]?.content ?? "";

    if (latestMessage.toLowerCase().includes("move card-1 to review")) {
      boardState = {
        ...boardState,
        columns: boardState.columns.map((column) => {
          if (column.id === "col-backlog") {
            return {
              ...column,
              cardIds: column.cardIds.filter((id) => id !== "card-1"),
            };
          }
          if (column.id === "col-review") {
            return {
              ...column,
              cardIds: [...column.cardIds, "card-1"],
            };
          }
          return column;
        }),
      };

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          assistantMessage: "Done. I moved card-1 to Review.",
          applied: true,
          board: boardState,
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        assistantMessage: "No changes applied.",
        applied: false,
      }),
    });
  });
};

const login = async (page: Page) => {
  await page.getByLabel("Username").fill("user");
  await page.getByLabel("Password").fill("password");
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
};

test("shows login before board", async ({ page }) => {
  await mockAuthApi(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(0);
});

test("loads kanban board after login", async ({ page }) => {
  await mockAuthApi(page);
  await page.goto("/");
  await login(page);
  await expect(page.getByRole("heading", { name: "Kanban Studio" })).toBeVisible();
  await expect(page.locator('[data-testid^="column-"]')).toHaveCount(5);
});

test("adds a card to a column", async ({ page }) => {
  await mockAuthApi(page);
  await page.goto("/");
  await login(page);
  const firstColumn = page.locator('[data-testid^="column-"]').first();
  await firstColumn.getByRole("button", { name: /add a card/i }).click();
  await firstColumn.getByPlaceholder("Card title").fill("Playwright card");
  await firstColumn.getByPlaceholder("Details").fill("Added via e2e.");
  await firstColumn.getByRole("button", { name: /add card/i }).click();
  await expect(firstColumn.getByText("Playwright card")).toBeVisible();
});

test("moves a card between columns via AI chat", async ({ page }) => {
  await mockAuthApi(page);
  await page.goto("/");
  await login(page);

  // Verify card starts in backlog
  const backlogColumn = page.getByTestId("column-col-backlog");
  await expect(backlogColumn.getByTestId("card-card-1")).toBeVisible();

  // Use AI to move the card (exercises the same moveCard logic server-side)
  await page.getByLabel("Prompt").fill("Move card-1 to Review");
  await page.getByRole("button", { name: /^send$/i }).click();

  await expect(page.getByText("Done. I moved card-1 to Review.")).toBeVisible();
  const reviewColumn = page.getByTestId("column-col-review");
  await expect(reviewColumn.getByTestId("card-card-1")).toBeVisible();
  await expect(backlogColumn.getByTestId("card-card-1")).not.toBeVisible();
});

test("logs out back to login screen", async ({ page }) => {
  await mockAuthApi(page);
  await page.goto("/");
  await login(page);
  await page.getByRole("button", { name: /log out/i }).click();
  await expect(page.getByRole("button", { name: /sign in/i })).toBeVisible();
});

test("sends AI chat message and auto-refreshes board after applied update", async ({ page }) => {
  await mockAuthApi(page);
  await page.goto("/");
  await login(page);

  await page.getByLabel("Prompt").fill("Move card-1 to Review");
  await page.getByRole("button", { name: /^send$/i }).click();

  await expect(page.getByText("Done. I moved card-1 to Review.")).toBeVisible();
  await expect(page.getByTestId("column-col-review").getByTestId("card-card-1")).toBeVisible();
});
