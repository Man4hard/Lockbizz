import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), update: vi.fn(), eq: vi.fn(), is: vi.fn(), select: vi.fn(), single: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from } }));
import { deleteDeviceFromShop } from "@/lib/device-delete";

describe("delete a device from the shop", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.from.mockReturnValue({ update: mocks.update });
    mocks.update.mockReturnValue({ eq: mocks.eq });
    mocks.eq.mockReturnValue({ is: mocks.is });
    mocks.is.mockReturnValue({ select: mocks.select });
    mocks.select.mockReturnValue({ single: mocks.single });
  });
  it("removes only the selected device without deleting history or refunding slots", async () => {
    mocks.single.mockResolvedValue({ data: { id: "device-1" }, error: null });
    expect(await deleteDeviceFromShop("device-1")).toBe("device-1");
    expect(mocks.from).toHaveBeenCalledExactlyOnceWith("devices");
    expect(mocks.update).toHaveBeenCalledExactlyOnceWith({ deleted_at: expect.any(String) });
    expect(mocks.eq).toHaveBeenCalledExactlyOnceWith("id", "device-1");
    expect(mocks.is).toHaveBeenCalledExactlyOnceWith("deleted_at", null);
  });
  it("reports a refused deletion rather than claiming success", async () => {
    mocks.single.mockResolvedValue({ data: null, error: { message: "Permission denied" } });
    await expect(deleteDeviceFromShop("device-1")).rejects.toThrow("Permission denied");
  });
  it("does not claim success for a missing or already removed device", async () => {
    mocks.single.mockResolvedValue({ data: null, error: null });
    await expect(deleteDeviceFromShop("device-1")).rejects.toThrow("Device not found or already deleted.");
  });
});