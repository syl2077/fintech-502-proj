import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

describe("WIS Rail alternative-investment resilience demo", () => {
  it("keeps the demo focused on one redemption breakdown", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText("One redemption request. Three versions of the truth.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Participant impact" }));
    expect(await screen.findByText("The same failure lands differently on each party.")).toBeInTheDocument();
  });

  it("moves from breakdown detection to a synchronized outcome", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(await screen.findByRole("button", { name: /Run breakdown simulation/i }));
    expect(await screen.findByText("The request is late, gated, and still counted as available cash.")).toBeInTheDocument();

    const applyButton = screen.getByRole("button", { name: /Apply shared controls/i });
    await waitFor(() => expect(applyButton).toBeEnabled());
    await user.click(applyButton);
    expect(await screen.findByText("Every party now sees the same executable amount and next action.")).toBeInTheDocument();
  });
});
