import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { enrollBlockReason } from "@/lib/license";

export function usePhoneAllowance() {
  return useQuery({
    queryKey: ["phone-allowance"],
    refetchInterval: 30000,
    queryFn: async () => {
      const { data: tenant, error } = await supabase.from("tenants").select("prepaid_remaining, prepaid_used, status, license_expiry").single();
      if (error || !tenant) throw new Error("Could not load your phone allowance");
      return {
        ...tenant,
        remaining: tenant.prepaid_remaining,
        block: enrollBlockReason(tenant, new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10)),
      };
    },
  });
}

export function PhoneAllowance() {
  const { data, isLoading, isError } = usePhoneAllowance();
  const { lang } = useI18n();
  return <section aria-label="Phone allowance" className="mb-5 flex flex-wrap items-center justify-between gap-3 border-y py-4">
    <div>
      <p className="text-sm font-semibold">{lang === "ur" ? "باقی فون کی گنجائش" : "Phone slots remaining"}</p>
      <p className="font-display text-2xl font-bold">{isLoading ? "…" : data?.remaining ?? "—"}</p>
    </div>
    <div className="max-w-sm text-sm text-muted-foreground">
      {isError ? <p>Could not load your allowance. Please refresh.</p> : data?.block ? <p className="text-destructive">{data.block}</p> : <p>{lang === "ur" ? "مزید فون شامل کرنے کے لیے سپر ایڈمن کو ادائیگی کریں۔" : "Pay Super Admin to add more phone slots."}</p>}
    </div>
  </section>;
}