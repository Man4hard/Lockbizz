import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { deleteDeviceFromShop } from "@/lib/device-delete";
import { useI18n } from "@/lib/i18n";

export function DeleteDeviceButton({ deviceId, name }: { deviceId: string; name: string }) {
  const [open, setOpen] = useState(false);
  const { lang } = useI18n();
  const ur = lang === "ur";
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: () => deleteDeviceFromShop(deviceId),
    onSuccess: async () => {
      setOpen(false);
      toast.success(ur ? "فون دکان کی فہرست سے حذف ہو گیا" : "Device deleted from the shop's list");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["devices"] }),
        qc.invalidateQueries({ queryKey: ["customer"] }),
        qc.invalidateQueries({ queryKey: ["dashboard"] }),
      ]);
    },
  });
  return (
    <>
      <Button size="sm" variant="outline" className="border-destructive/40 text-destructive hover:text-destructive"
        onClick={() => { remove.reset(); setOpen(true); }}>
        <Trash2 /> {ur ? "حذف کریں" : "Delete device"}
      </Button>
      <AlertDialog open={open} onOpenChange={(value) => { if (!remove.isPending) setOpen(value); }}>
        <AlertDialogContent className="max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>{ur ? "یہ فون حذف کریں؟" : "Delete this device?"}</AlertDialogTitle>
            <AlertDialogDescription className="break-words">
              {ur
                ? `${name} دکان کی فہرست سے ہٹ جائے گا۔ گاہک، اقساط اور ادائیگیوں کا ریکارڈ محفوظ رہے گا۔ ادا شدہ فون سلاٹ واپس نہیں ملے گا، اور مفت ٹیسٹ فون کی حد دوبارہ شروع نہیں ہوگی۔`
                : `${name} will be removed from the shop's list. Customer, installment and payment records stay saved. This does not refund a paid phone slot or reset the free test-phone allowance.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <p className="text-sm font-medium text-destructive">
            {ur
              ? "یہ فون اَن لاک یا ریلیز نہیں کرے گا۔ حذف کرنے کے بعد فون چیک اِن نہیں کر سکے گا۔ پہلے فون پر پابندیاں ختم ہونے کی تصدیق کریں۔"
              : "This does not unlock or release the phone. It will stop checking in after deletion. Confirm restrictions are removed on the physical phone first."}
          </p>
          {remove.error && <p role="alert" className="text-sm text-destructive">{remove.error.message}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>{ur ? "منسوخ" : "Cancel"}</AlertDialogCancel>
            <Button variant="destructive" disabled={remove.isPending} onClick={() => remove.mutate()}>
              <Trash2 /> {remove.isPending ? (ur ? "حذف ہو رہا ہے…" : "Deleting…") : (ur ? "فون حذف کریں" : "Delete device")}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}