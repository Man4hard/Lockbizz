import type { SupabaseClient } from "@supabase/supabase-js";

export async function assertSuperAdmin(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "super_admin" });
  if (error || !data) throw new Error("Only the Lockbizz super admin can do this");
}
