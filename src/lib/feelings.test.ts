import { describe, expect, it } from "vitest";
import {
  mapFeelingDuringToLegacyValue,
  mapLegacyFeeling,
  resolveFeelingDuring,
} from "./feelings";

describe("feelings", () => {
  it("maps legacy numeric feelings to the current labels", () => {
    expect(mapLegacyFeeling(1)).toBe("sad");
    expect(mapLegacyFeeling(2)).toBe("neutral");
    expect(mapLegacyFeeling(3)).toBe("smile");
    expect(mapLegacyFeeling(4)).toBe("happy");
    expect(mapLegacyFeeling(5)).toBeNull();
  });

  it("maps current during feelings back to legacy values", () => {
    expect(mapFeelingDuringToLegacyValue("sad")).toBe(1);
    expect(mapFeelingDuringToLegacyValue("neutral")).toBe(2);
    expect(mapFeelingDuringToLegacyValue("smile")).toBe(3);
    expect(mapFeelingDuringToLegacyValue("happy")).toBe(4);
    expect(mapFeelingDuringToLegacyValue(null)).toBeNull();
  });

  it("prefers an explicit feeling and falls back to the legacy rating", () => {
    expect(resolveFeelingDuring({ feeling: 1, feeling_during: "smile" })).toBe("smile");
    expect(resolveFeelingDuring({ feeling: 3 })).toBe("smile");
    expect(resolveFeelingDuring({ feeling_during: "invalid" })).toBeNull();
  });

});
