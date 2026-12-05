/** Backup for the setup QR: the one-time code typed into the phone app if it shows "Link this phone". */
export function LinkCode({ code }: { code: string }) {
  return (
    <div className="space-y-1 rounded-lg border border-dashed p-3 text-center">
      <p className="text-xs text-muted-foreground">If the phone app asks to "Link this phone", type this code:</p>
      <p className="font-mono text-2xl font-bold tracking-widest">{code}</p>
      <p className="text-[11px] text-muted-foreground">Works once, for 1 hour. Keep it private.</p>
    </div>
  );
}
