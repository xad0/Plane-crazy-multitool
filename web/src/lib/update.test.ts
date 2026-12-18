import { describe, expect, it } from "vitest";
import { describeUpdate, isNewer, parseVersion, pickUpdate, type Release } from "./update";

const apk = (v: string) => [{ name: `PC-Multitool-Android-v${v}.apk`, browser_download_url: `https://example.test/${v}.apk` }];
const rel = (v: string, extra: Partial<Release> = {}): Release => ({ tag_name: `android-v${v}`, assets: apk(v), ...extra });

describe("versions", () => {
  it("parses plain and v-prefixed versions", () => {
    expect(parseVersion("1.3.1")).toEqual([1, 3, 1]);
    expect(parseVersion("v2.0.10")).toEqual([2, 0, 10]);
    expect(parseVersion("1.3")).toBeNull();
    expect(parseVersion("latest")).toBeNull();
  });
  it("compares numerically, not as text", () => {
    expect(isNewer("1.10.0", "1.9.0")).toBe(true);
    expect(isNewer("1.3.1", "1.3.1")).toBe(false);
    expect(isNewer("1.3.0", "1.3.1")).toBe(false);
    expect(isNewer("bad", "1.0.0")).toBe(false);
  });
});

describe("pickUpdate", () => {
  it("chooses the newest Android release that is newer than the installed one", () => {
    const got = pickUpdate([rel("1.3.0"), rel("1.4.0"), rel("1.3.9")], "1.3.1");
    expect(got).toEqual({ version: "1.4.0", url: "https://example.test/1.4.0.apk" });
  });
  it("ignores desktop releases, drafts and releases without an APK", () => {
    const releases: Release[] = [{ tag_name: "v9.0.0", assets: apk("9.0.0") }, rel("2.0.0", { draft: true }), { tag_name: "android-v3.0.0", assets: [] }];
    expect(pickUpdate(releases, "1.0.0")).toBeUndefined();
  });
  it("returns nothing when already current", () => {
    expect(pickUpdate([rel("1.3.1")], "1.3.1")).toBeUndefined();
  });
});

describe("update status text", () => {
  it("describes the available version", () => {
    expect(describeUpdate({ status: "available", update: { version: "2.5.0", url: "https://example.test/app.apk" } })).toBe("Version 2.5.0 is available.");
  });
  it("describes checking, current and failed states", () => {
    expect(describeUpdate({ status: "checking" })).toBe("Checking...");
    expect(describeUpdate({ status: "current" })).toBe("You have the latest version.");
    expect(describeUpdate({ status: "failed" })).toContain("Could not reach GitHub");
  });
});
