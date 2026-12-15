import { describe, expect, it } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deleteShopFiles } from "@/lib/admin.server";

describe("deleting a shop's agreements", () => {
  it("removes every agreement file in the shop folder", async () => {
    const files = new Set(["t1/c1/agreement.jpg", "t1/c2/agreement.pdf", "t2/c9/agreement.jpg"]);
    const bucket = {
      list: async (prefix: string) => {
        const names = new Map<string, boolean>();
        for (const f of files) if (f.startsWith(prefix + "/")) { const rest = f.slice(prefix.length + 1).split("/"); names.set(rest[0]!, rest.length === 1); }
        return { data: [...names].map(([name, isFile]) => ({ name, id: isFile ? "x" : null })), error: null };
      },
      remove: async (paths: string[]) => { paths.forEach((p) => files.delete(p)); return { error: null }; },
    };
    await deleteShopFiles({ storage: { from: () => bucket } } as unknown as SupabaseClient, "t1");
    expect([...files]).toEqual(["t2/c9/agreement.jpg"]);
  });
});
