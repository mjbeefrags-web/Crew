import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { AllClear } from "./kit";

it("never says all is clear while something hasn't loaded", () => {
  const { rerender } = render(
    <AllClear waiting={false} missing>
      All caught up.
    </AllClear>,
  );
  expect(screen.queryByText("All caught up.")).toBeNull();
  expect(screen.getByText(/may be incomplete/)).toBeTruthy();

  rerender(
    <AllClear waiting missing={false}>
      All caught up.
    </AllClear>,
  );
  expect(screen.queryByText("All caught up.")).toBeNull();

  rerender(
    <AllClear waiting={false} missing={false}>
      All caught up.
    </AllClear>,
  );
  expect(screen.getByText("All caught up.")).toBeTruthy();
});
