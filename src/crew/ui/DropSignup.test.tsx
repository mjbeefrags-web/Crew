import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { DropSignup } from "./DropSignup";

describe("DropSignup", () => {
  it("promises only the next drop, never a date or a restock", () => {
    render(<DropSignup />);
    expect(
      screen.getByLabelText("Hear about the next drop first"),
    ).toHaveAttribute("type", "email");
    expect(screen.getByRole("button", { name: "Join" })).toHaveClass(
      "btn--light",
    );
  });

  it("asks for a valid address before sending anything", () => {
    render(
      <DropSignup quiet label="A size gone? Hear about the next drop first." />,
    );
    const join = screen.getByRole("button", { name: "Join" });
    expect(join).toHaveClass("btn--line");
    fireEvent.change(screen.getByLabelText(/next drop/), {
      target: { value: "not-an-address" },
    });
    fireEvent.click(join);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter a valid email address.",
    );
    expect(screen.getByLabelText(/next drop/)).toHaveAttribute(
      "aria-invalid",
      "true",
    );
  });

  it("gives every form on the page its own field ids", () => {
    render(
      <>
        <DropSignup />
        <DropSignup quiet label="Second" />
      </>,
    );
    const first = screen.getByLabelText("Hear about the next drop first");
    const second = screen.getByLabelText("Second");
    expect(first.id).not.toBe(second.id);
  });
});
