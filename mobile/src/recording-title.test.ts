import { describe, expect, it } from "vitest";
import { generateRecordingTitle } from "./recording-title";

describe("live recording titles", () => {
  const startedAt = Date.parse("2026-10-23T05:30:00Z");

  it("uses the imported activity title buckets and the activity type", async () => {
    expect(await generateRecordingTitle("run", startedAt, [], "Europe/Brussels")).toBe("Morning run");
    expect(await generateRecordingTitle("walk", startedAt, [], "Europe/Brussels")).toBe("Morning walk");
    expect(await generateRecordingTitle("dance", startedAt, [], "Europe/Brussels")).toBe("Morning dance");
  });

  it("uses the recording start time in the supplied local timezone", async () => {
    const earlyMorning = Date.parse("2026-10-23T04:30:00Z");
    expect(await generateRecordingTitle("ride", earlyMorning, [], "Europe/Brussels")).toBe("Early morning ride");
  });
});
