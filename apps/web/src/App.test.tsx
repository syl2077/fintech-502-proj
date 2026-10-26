import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import App from "./App";

describe("WIS Rail product UI", () => {
  it("renders the operational overview and navigates to the instruction inbox", async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(await screen.findByText("Shared status, without the status meeting.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Instruction inbox" }));
    expect(await screen.findByText("One queue for every handoff.")).toBeInTheDocument();
  });

  it("keeps model weights visible on the publish form", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole("button", { name: "Publish model" }));
    expect(await screen.findByText("100.0%")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Publish model version/i })).toBeEnabled();
  });
});
