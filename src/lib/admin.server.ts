import type { SupabaseClient } from "@supabase/supabase-js";

export async function assertSuperAdmin(supabase: SupabaseClient, userId: string) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "super_admin" });
  if (error || !data) throw new Error("Only the Lockbizz super admin can do this");
}

/** Counts and logins needed to decide whether a shop may be deleted. `db` must be the admin client. */
export async function shopDeleteInfo(db: SupabaseClient, tenantId: string) {
  const [profiles, phones, customers] = await Promise.all([
    db.from("profiles").select("id").eq("tenant_id", tenantId),
    db.from("devices").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).is("deleted_at", null).eq("is_test", false).neq("enrollment_status", "released"),
    db.from("customers").select("id", { count: "exact", head: true }).eq("tenant_id", tenantId).is("deleted_at", null),
  ]);
  const failed = profiles.error ?? phones.error ?? customers.error;
  if (failed) throw new Error(failed.message);
  const userIds = ((profiles.data ?? []) as { id: string }[]).map((p) => p.id);
  let isAdminShop = false;
  if (userIds.length) {
    const { data: admins, error } = await db.from("user_roles").select("user_id").eq("role", "super_admin").in("user_id", userIds);
    if (error) throw new Error(error.message);
    isAdminShop = (admins ?? []).length > 0;
  }
  return { userIds, isAdminShop, activePhones: phones.count ?? 0, customers: customers.count ?? 0 };
}

/**
 * Removes a shop and everything it owns. The shop row goes last, so a run that fails
 * part-way leaves the shop in the list (suspended) and can simply be run again.
 */
export async function deleteShopData(db: SupabaseClient, tenantId: string, userIds: string[], tables: readonly string[]) {
  const stopped = await db.from("tenants").update({ status: "suspended" }).eq("id", tenantId);
  if (stopped.error) throw new Error(stopped.error.message);
  await deleteShopFiles(db, tenantId);
  for (const table of tables) {
    const { error } = await db.from(table).delete().eq("tenant_id", tenantId);
    if (error) throw new Error(`Could not delete ${table}: ${error.message}`);
  }
  for (const id of userIds) {
    const { error } = await db.auth.admin.deleteUser(id);
    if (error && error.status !== 404) throw new Error(`Could not delete the shop login: ${error.message}`);
  }
  const profiles = await db.from("profiles").delete().eq("tenant_id", tenantId);
  if (profiles.error) throw new Error(profiles.error.message);
  const shop = await db.from("tenants").delete().eq("id", tenantId);
  if (shop.error) throw new Error(shop.error.message);
}

/** Removes the shop's signed agreements first, so links issued before deletion stop opening at once. */
export async function deleteShopFiles(db: SupabaseClient, tenantId: string) {
  const bucket = db.storage.from("agreements");
  for (;;) {
    const folders = await bucket.list(tenantId, { limit: 100 });
    if (folders.error) throw new Error(`Could not list agreement files: ${folders.error.message}`);
    if (!folders.data.length) return;
    const paths: string[] = [];
    for (const entry of folders.data) {
      const base = `${tenantId}/${entry.name}`;
      if (entry.id) { paths.push(base); continue; } // a file directly in the shop folder
      const files = await bucket.list(base, { limit: 1000 });
      if (files.error) throw new Error(`Could not list agreement files: ${files.error.message}`);
      paths.push(...files.data.map((f) => `${base}/${f.name}`));
    }
    if (!paths.length) return;
    const removed = await bucket.remove(paths);
    if (removed.error) throw new Error(`Could not delete agreement files: ${removed.error.message}`);
  }
}
