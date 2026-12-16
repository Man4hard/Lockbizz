import { describe, expect, it } from "vitest";
import { checksumMatches, classifyTvActivation, looksLikeApk, tvActivationOk, tvInstallOk, tvAppOnTv } from "@/lib/tv-activate";

const installed = "package:/data/app/pk.lockbizz.tv/base.apk";
const features = "feature:android.software.leanback\nfeature:android.software.device_admin\n";
const facts = (over: Partial<Parameters<typeof classifyTvActivation>[0]>) =>
  classifyTvActivation({ pmPath: installed, features, dpm: "", policy: "", ...over });

describe("TV protection result", () => {
  it("is on only when the TV confirms it", () => {
    const r = facts({ dpm: "Success: Device owner set to package pk.lockbizz.tv\nActive admin set to component {pk.lockbizz.tv/pk.lockbizz.app.LockbizzAdminReceiver}" });
    expect(r).toBe("activated");
    expect(tvActivationOk(r)).toBe(true);
  });

  it("asks to install the app when it is missing", () => {
    expect(facts({ pmPath: "" })).toBe("app_missing");
  });

  it("asks to remove the Google account when the TV has one", () => {
    const r = facts({ dpm: "java.lang.IllegalStateException: Not allowed to set the device owner because there are already some accounts on the device" });
    expect(r).toBe("accounts");
    expect(tvActivationOk(r)).toBe(false);
  });

  it("reports extra user profiles", () => {
    expect(facts({ dpm: "java.lang.IllegalStateException: Not allowed to set the device owner because there are already several users on the device" })).toBe("users");
  });

  it("treats a TV already protected by Lockbizz as done", () => {
    const r = facts({
      dpm: "java.lang.IllegalStateException: Trying to set the device owner, but device owner is already set.",
      policy: "Device Owner:\n  admin=ComponentInfo{pk.lockbizz.tv/pk.lockbizz.app.LockbizzAdminReceiver}\n  name=Lockbizz",
    });
    expect(r).toBe("already_active");
  });

  it("never reports success when another app manages the TV", () => {
    const r = facts({
      dpm: "java.lang.IllegalStateException: Trying to set the device owner, but device owner is already set.",
      policy: "Device Owner:\n  admin=ComponentInfo{com.other.mdm/.Admin}\n",
    });
    expect(r).toBe("other_owner");
    expect(tvActivationOk(r)).toBe(false);
  });

  it("warns when the TV model cannot protect apps", () => {
    const r = facts({ features: "feature:android.software.leanback\n", dpm: "java.lang.RuntimeException: Can't set package ComponentInfo{pk.lockbizz.tv/pk.lockbizz.app.LockbizzAdminReceiver} as device owner." });
    expect(r).toBe("unsupported");
  });

  it("reports any other refusal as not protected", () => {
    const r = facts({ dpm: "Error: Unknown admin: ComponentInfo{pk.lockbizz.tv/pk.lockbizz.app.LockbizzAdminReceiver}" });
    expect(r).toBe("failed");
    expect(tvActivationOk(r)).toBe(false);
  });
});

describe("TV app file before it goes onto a TV", () => {
  const hex = "a07d5d9d18a921fcb057d6ad0f92a66a3bda9a027c09a5de894a5ce65fa50f5a";
  const short = "oH1dnRipIfywV9atD5KmajvamgJ8CaXeiUpc5l-lD1o";

  it("accepts the official file whichever way its checksum was saved", () => {
    expect(checksumMatches(hex, hex)).toBe(true);
    expect(checksumMatches(hex, hex.toUpperCase())).toBe(true);
    expect(checksumMatches(hex, short)).toBe(true);
    expect(checksumMatches(hex, `${short}=`)).toBe(true);
  });

  it("refuses a file that is not the official one", () => {
    const other = `b${hex.slice(1)}`;
    expect(checksumMatches(other, hex)).toBe(false);
    expect(checksumMatches(other, short)).toBe(false);
    expect(checksumMatches("", hex)).toBe(false);
  });

  it("has nothing to compare when no checksum is saved", () => {
    expect(checksumMatches(hex, null)).toBe(true);
    expect(checksumMatches(hex, "  ")).toBe(true);
  });

  it("refuses a file that is not an Android app", () => {
    expect(looksLikeApk(new Uint8Array([0x50, 0x4b, 3, 4, 0, 0]))).toBe(true);
    expect(looksLikeApk(new TextEncoder().encode("<!DOCTYPE html><html>"))).toBe(false);
    expect(looksLikeApk(new Uint8Array())).toBe(false);
  });

  it("counts the app as installed only when the TV says Success", () => {
    expect(tvInstallOk("Success\n")).toBe(true);
    expect(tvInstallOk("Performing Streamed Install\nSuccess")).toBe(true);
    expect(tvInstallOk("Failure [INSTALL_FAILED_INSUFFICIENT_STORAGE]")).toBe(false);
    expect(tvInstallOk("")).toBe(false);
  });
});

describe("binding code after install", () => {
  it("is held back only while the TV app is missing", () => {
    expect(tvAppOnTv("app_missing")).toBe(false);
    expect(tvAppOnTv("activated")).toBe(true);
    expect(tvAppOnTv("already_active")).toBe(true);
    expect(tvAppOnTv("accounts")).toBe(true);
  });
});
