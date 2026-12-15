import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { enrollBlockReason } from "@/lib/license";

export function usePhoneAllowance(deviceType?: "phone" | "tv") {
  return useQuery({
    queryKey: ["phone-allowance", deviceType ?? "shop"],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data: tenant, error } = await supabase.from("tenants").select("prepaid_remaining, prepaid_used, status, license_expiry, shop_type, tv_prepaid_remaining, tv_prepaid_used").single();
      if (error || !tenant) throw new Error("Could not load your phone allowance");
      return {
        ...tenant,
        remaining: (deviceType ?? (tenant.shop_type === "tv" ? "tv" : "phone")) === "tv" ? tenant.tv_prepaid_remaining : tenant.prepaid_remaining,
        block: enrollBlockReason(tenant, new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10), deviceType),
      };
    },
  });
}

export function PhoneAllowance({ deviceType }: { deviceType?: "phone" | "tv" } = {}) {
  const { data, isLoading, isError } = usePhoneAllowance(deviceType);
  const { lang } = useI18n();
  if (data?.shop_type === "hybrid" && !deviceType) return <section aria-label="Phone and TV allowances" className="mb-5 flex flex-wrap gap-6 border-y py-4">
    <div><p className="text-sm font-semibold">{lang === "ur" ? "باقی فون کی گنجائش" : "Phone slots remaining"}</p><p className="font-display text-2xl font-bold">{data.prepaid_remaining}</p></div>
    <div><p className="text-sm font-semibold">{lang === "ur" ? "باقی ٹی وی کی گنجائش" : "TV slots remaining"}</p><p className="font-display text-2xl font-bold">{data.tv_prepaid_remaining}</p></div>
    <p className="text-sm text-muted-foreground">{lang === "ur" ? "فون اور ٹی وی کی گنجائش الگ ہے۔ مزید کے لیے سپر ایڈمن کو ادائیگی کریں۔" : "Phone and TV slots are separate. Pay Super Admin to add more."}</p>
  </section>;
  const tv = deviceType === "tv" || (!deviceType && data?.shop_type === "tv");
  return <section aria-label={tv ? "TV allowance" : "Phone allowance"} className="mb-5 flex flex-wrap items-center justify-between gap-3 border-y py-4">
    <div>
      <p className="text-sm font-semibold">{tv ? (lang === "ur" ? "باقی ٹی وی کی گنجائش" : "TV slots remaining") : (lang === "ur" ? "باقی فون کی گنجائش" : "Phone slots remaining")}</p>
      <p className="font-display text-2xl font-bold">{isLoading ? "…" : data?.remaining ?? "—"}</p>
    </div>
    <div className="max-w-sm text-sm text-muted-foreground">
      {isError ? <p>Could not load your allowance. Please refresh.</p> : data?.block ? <p className="text-destructive">{data.block}</p> : <p>{tv ? (lang === "ur" ? "مزید ٹی وی کے لیے سپر ایڈمن کو ادائیگی کریں۔" : "Pay Super Admin to add more TV slots.") : (lang === "ur" ? "مزید فون شامل کرنے کے لیے سپر ایڈمن کو ادائیگی کریں۔" : "Pay Super Admin to add more phone slots.")}</p>}
    </div>
  </section>;
}