import { describe, expect, it } from "vitest";
import { companionPhoto, openingLayout, planStoryScenes } from "./storyReaderLayout";

describe("immersive Story layout", () => {
  it("uses a text fallback and only pairs a portrait when another photo exists", () => {
    expect(openingLayout(undefined, false, false)).toBe("text");
    expect(openingLayout("landscape", true, true)).toBe("landscape");
    expect(openingLayout("portrait", true, false)).toBe("portrait");
    expect(openingLayout("portrait", true, true)).toBe("pair");
  });
  it("keeps the only photo on another activity and prefers a photo from the cover's activity", () => {
    expect(companionPhoto([{photos:["cover"]}, {photos:["other"]}], "cover", photo => photo)).toBeUndefined();
    expect(companionPhoto([{photos:["river","bridge"]}, {photos:["cover","trees"]}], "cover", photo => photo)).toBe("trees");
  });
  it("collapses repeated or secondary routes without dropping them", () => {
    const route = { hasRoute: true, route: "track", photoCount: 1, hasNote: false };
    expect(planStoryScenes([route, route, { ...route, route: "different", photoCount: 0, hasNote: true }]))
      .toEqual([{compactRoute:false}, {compactRoute:true}, {compactRoute:true}]);
  });
});
