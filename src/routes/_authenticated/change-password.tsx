import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/brand";

export const Route = createFileRoute("/_authenticated/change-password")({
  staticData: { sitemap: false },
  head: () => ({
    meta: [
      { title: "Change password — Lockbizz" },
      { name: "description", content: "Choose your own password for your shop login." },
      { property: "og:title", content: "Change password — Lockbizz" },
      { property: "og:description", content: "Choose your own password for your shop login." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ChangePassword,
});

function ChangePassword() {
  const nav = useNavigate();
  const [cur, setCur] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw !== pw2) { toast.error("Passwords do not match"); return; }
    setBusy(true);
    try {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.auth.updateUser({ password: pw, current_password: cur } as never);
      if (error) throw error;
      if (u.user) await supabase.from("profiles").update({ must_change_password: false }).eq("id", u.user.id);
      toast.success("Password changed");
      nav({ to: "/dashboard" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not change password");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <PageHeader title="Choose your password" subtitle="For your safety, replace the starting password you were given." />
      <form onSubmit={submit} className="lb-card max-w-sm space-y-4 p-5">
        <div className="space-y-1.5"><Label htmlFor="cur">Current password</Label><Input id="cur" type="password" required value={cur} onChange={(e) => setCur(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="pw">New password</Label><Input id="pw" type="password" required minLength={8} value={pw} onChange={(e) => setPw(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="pw2">Repeat new password</Label><Input id="pw2" type="password" required minLength={8} value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
        <Button type="submit" className="w-full" disabled={busy}>{busy ? "Saving…" : "Save password"}</Button>
      </form>
    </>
  );
}
