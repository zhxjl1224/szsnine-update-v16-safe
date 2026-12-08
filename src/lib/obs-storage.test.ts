import { afterEach, describe, expect, it } from "vitest";
import { obsConfig, obsKey, obsPublicUrl } from "./obs-storage.server";

const vars = ["OBS_ACCESS_KEY_ID", "OBS_SECRET_ACCESS_KEY", "OBS_ENDPOINT", "OBS_BUCKET", "OBS_PUBLIC_BASE_URL"];
afterEach(() => vars.forEach((v) => delete process.env[v]));
const setAll = () => Object.assign(process.env, { OBS_ACCESS_KEY_ID: "a", OBS_SECRET_ACCESS_KEY: "s", OBS_ENDPOINT: "obs.ap-southeast-1.myhuaweicloud.com", OBS_BUCKET: "szsnine1224", OBS_PUBLIC_BASE_URL: "http://video.szsnine.com.cn/" });

describe("OBS storage", () => {
  it("stays off unless every variable is set", () => {
    setAll(); delete process.env["OBS_SECRET_ACCESS_KEY"];
    expect(obsConfig()).toBeNull();
  });
  it("builds public links on the bound domain", () => {
    setAll();
    expect(obsConfig()?.server).toBe("https://obs.ap-southeast-1.myhuaweicloud.com");
    expect(obsPublicUrl(obsKey("video-cache", "abc.mp4"))).toBe("http://video.szsnine.com.cn/video-cache/abc.mp4");
  });
});
