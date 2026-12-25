import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CommercialEvidenceCard } from "./CommercialEvidenceCard";
const header =
  "Budget currency,Date range,Advertiser account ID,Campaign ID,Ad group ID,Target ID,Search term,Matched target,Clicks,Total cost,Units sold (promoted),Units sold (halo)";
const data = header + "\nGBP,period,1,2,3,4,tins,exact,4,0.8,2,1";
describe("commercial evidence dashboard", () => {
  it("shows unknown contribution until an owner supplies a royalty assumption", async () => {
    render(<CommercialEvidenceCard />);
    expect(screen.getByText(/No report loaded/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Search Terms CSV"), {
      target: { files: [{ size: data.length, text: async () => data }] },
    });
    expect(await screen.findByText("Unknown")).toBeInTheDocument();
    fireEvent.change(
      screen.getByLabelText(/Assumed royalty per promoted unit/),
      { target: { value: "2.22" } },
    );
    expect(screen.getByText(/3.64/)).toBeInTheDocument();
    expect(screen.getByText(/An estimate only/)).toBeInTheDocument();
  });
  it("does not treat malformed input as zero spend", async () => {
    render(<CommercialEvidenceCard />);
    fireEvent.change(screen.getByLabelText("Search Terms CSV"), {
      target: { files: [{ size: 14, text: async () => "wrong,report" }] },
    });
    expect(await screen.findByRole("alert")).toHaveTextContent(/no data rows/i);
  });
});
