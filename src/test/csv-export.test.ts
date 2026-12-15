import { describe, expect, it } from "vitest";
import { toCsv } from "@/lib/format";

describe("report downloads", () => {
  it("keeps text that looks like a spreadsheet formula as plain text", () => {
    const csv = toCsv([{ Customer: '=HYPERLINK("http://x","Ali")', Method: "+cmd", Note: " @SUM(A1)", Ref: "-2+3" }]);
    const [, row] = csv.split("\n");
    expect(row).toBe(`"'=HYPERLINK(""http://x"",""Ali"")","'+cmd","' @SUM(A1)","'-2+3"`);
  });
  it("leaves ordinary names and numeric amounts unchanged", () => {
    expect(toCsv([{ Customer: "Ali Khan", Amount: -500, Paid: 1200 }])).toBe('Customer,Amount,Paid\n"Ali Khan","-500","1200"');
  });
});
