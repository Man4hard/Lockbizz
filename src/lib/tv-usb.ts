import { TV_ADMIN, TV_APK_TMP, TV_PACKAGE, classifyTvActivation, tvInstallOk, type TvActivationResult, type TvApkProblem } from "@/lib/tv-activate";

export type TvUsbStage = "approve" | "download" | "install" | "working";

export type TvUsbOutcome =
  | { kind: "no_usb" }
  | { kind: "cancelled" }
  | { kind: "need_file"; reason: TvApkProblem }
  | { kind: "install_failed"; detail: string }
  | { kind: "result"; result: TvActivationResult; detail: string; installed: boolean };

/** Supplies the TV app file, asked for only when the TV does not have the app yet. */
export type TvApkSource = () => Promise<{ ok: true; bytes: Uint8Array } | { ok: false; reason: TvApkProblem }>;

const CHUNK = 64 * 1024;

/**
 * Talks to the TV over the USB cable from the browser: puts the TV app on it when missing, then
 * switches protection on. The USB libraries are browser-only, so they are loaded here, on the tap,
 * and never when the page is prepared on the server.
 */
export async function activateTvOverUsb(onStage: (s: TvUsbStage, percent?: number) => void, getApk: TvApkSource): Promise<TvUsbOutcome> {
  const [{ AdbDaemonWebUsbDeviceManager }, { Adb, AdbDaemonTransport }, { default: AdbWebCredentialStore }, { ReadableStream }] = await Promise.all([
    import("@yume-chan/adb-daemon-webusb"),
    import("@yume-chan/adb"),
    import("@yume-chan/adb-credential-web"),
    import("@yume-chan/stream-extra"),
  ]);
  const manager = AdbDaemonWebUsbDeviceManager.BROWSER;
  if (!manager) return { kind: "no_usb" };
  const device = await manager.requestDevice();
  if (!device) return { kind: "cancelled" };

  onStage("approve");
  const connection = await device.connect();
  const transport = await AdbDaemonTransport.authenticate({
    serial: device.serial,
    connection,
    credentialStore: new AdbWebCredentialStore("Lockbizz"),
  });
  const adb = new Adb(transport);
  try {
    const sh = (cmd: string) => adb.subprocess.noneProtocol.spawnWaitText(cmd);
    let pmPath = await sh(`pm path ${TV_PACKAGE}`);
    let installed = false;

    if (!pmPath.includes("package:")) {
      onStage("download");
      const apk = await getApk();
      if (!apk.ok) return { kind: "need_file", reason: apk.reason };
      const bytes = apk.bytes;

      onStage("install", 0);
      let sent = 0;
      const sync = await adb.sync();
      try {
        await sync.write({
          filename: TV_APK_TMP,
          permission: 0o644,
          file: new ReadableStream<Uint8Array>({
            pull(controller) {
              if (sent >= bytes.length) {
                controller.close();
                return;
              }
              controller.enqueue(bytes.subarray(sent, sent + CHUNK));
              sent = Math.min(bytes.length, sent + CHUNK);
              onStage("install", Math.floor((sent / bytes.length) * 100));
            },
          }),
        });
      } finally {
        await sync.dispose().catch(() => {});
      }
      const out = await sh(`pm install -r ${TV_APK_TMP}`);
      await sh(`rm -f ${TV_APK_TMP}`).catch(() => "");
      pmPath = await sh(`pm path ${TV_PACKAGE}`);
      if (!tvInstallOk(out) || !pmPath.includes("package:")) {
        return { kind: "install_failed", detail: out.trim().slice(0, 600) };
      }
      installed = true;
    }

    onStage("working");
    const features = await sh("pm list features");
    const dpm = await sh(`dpm set-device-owner ${TV_ADMIN}`);
    const policy = /Success/i.test(dpm) ? "" : await sh("dumpsys device_policy");
    return { kind: "result", result: classifyTvActivation({ pmPath, features, dpm, policy }), detail: dpm.trim().slice(0, 600), installed };
  } finally {
    await adb.close().catch(() => {});
  }
}
