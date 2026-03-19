import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AISidebar } from "@/components/AISidebar";

describe("AISidebar", () => {
  it("submits prompt when send is clicked", async () => {
    const onSubmit = vi.fn();

    render(
      <AISidebar
        messages={[]}
        inputValue="Move card-1 to Review"
        onInputChange={vi.fn()}
        onSubmit={onSubmit}
        isSending={false}
        error={null}
      />
    );

    await userEvent.click(screen.getByRole("button", { name: /send/i }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("shows assistant and user messages", () => {
    render(
      <AISidebar
        messages={[
          { role: "user", content: "Move one card" },
          { role: "assistant", content: "Done" },
        ]}
        inputValue=""
        onInputChange={vi.fn()}
        onSubmit={vi.fn()}
        isSending={false}
        error={null}
      />
    );

    expect(screen.getByText("Move one card")).toBeVisible();
    expect(screen.getByText("Done")).toBeVisible();
  });

  it("disables send when input is empty", () => {
    render(
      <AISidebar
        messages={[]}
        inputValue="   "
        onInputChange={vi.fn()}
        onSubmit={vi.fn()}
        isSending={false}
        error={null}
      />
    );

    expect(screen.getByRole("button", { name: /send/i })).toBeDisabled();
  });
});
