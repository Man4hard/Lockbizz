import { supabase } from "@/integrations/supabase/client";

/** Hide only this tenant-visible device; retain its financial and enrollment records. */
export async function deleteDeviceFromShop(deviceId: string) {
  const { data, error } = await supabase
    .from("devices")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", deviceId)
    .is("deleted_at", null)
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Device not found or already deleted.");
  return data.id;
}