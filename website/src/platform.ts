export async function detect() {
  const nav = navigator as Navigator & {
    userAgentData?: {
      platform: string;
      getHighEntropyValues(
        keys: string[],
      ): Promise<{ architecture?: string; bitness?: string }>;
    };
  };
  const ua = nav.userAgent;
  const hint = nav.userAgentData;
  const platform = hint?.platform || ua;
  const mobile =
    /iPhone|iPad|Android|CrOS/i.test(ua) ||
    (/Mac/.test(platform) && nav.maxTouchPoints > 1);
  const os = mobile
    ? ""
    : /Mac/i.test(platform)
      ? "mac"
      : /Win/i.test(platform)
        ? "win"
        : /Linux/i.test(platform)
          ? "linux"
          : "";
  if (!os) return { os, arch: "" };
  try {
    const info = await hint?.getHighEntropyValues(["architecture", "bitness"]);
    if (info?.bitness === "64" && info.architecture === "arm")
      return { os, arch: "arm64" };
    if (info?.bitness === "64" && info.architecture === "x86")
      return { os, arch: "x64" };
  } catch {}
  // Safari on Apple Silicon may report Intel. Never infer the Mac CPU from its UA.
  const arch = /aarch64|arm64/i.test(ua)
    ? "arm64"
    : os === "linux" && /x86_64/.test(ua)
      ? "x64"
      : "";
  return { os, arch };
}
