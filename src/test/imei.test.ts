import { describe, expect, it } from "vitest";
import { cleanImei, imei2Ok, imeiOk } from "@/lib/imei";

describe("IMEI rules", () => {
  it("keeps digits only, so pasted spaces or dashes do not break saving", () => {
    expect(cleanImei(" 35 693-8035643809 ")).toBe("356938035643809");
  });
  it("IMEI 1 needs 14-16 digits", () => {
    expect(imeiOk("356938035643809")).toBe(true);
    expect(imeiOk("12345")).toBe(false);
  });
  it("IMEI 2 may be empty but not partial", () => {
    expect(imei2Ok("")).toBe(true);
    expect(imei2Ok("356938035643809")).toBe(true);
    expect(imei2Ok("3569")).toBe(false);
  });
});
