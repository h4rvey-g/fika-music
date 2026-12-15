import { describe, expect, it } from "vitest";
import { LIBRARY_COLUMN_DEFAULTS } from "../lib/library-preferences";
import { fitColumns } from "./use-workspace-layout";

describe("track column layout", () => {
  it("drops secondary columns before shrinking text, without changing the stored widths", () => {
    const columns = [...LIBRARY_COLUMN_DEFAULTS];
    expect(fitColumns(columns, 630).map(({ id }) => id)).toEqual([
      "playing", "title", "artist", "trackNumber", "durationSeconds", "rating",
    ]);
    expect(fitColumns(columns, 574).map(({ id }) => id)).toEqual([
      "playing", "title", "artist", "trackNumber", "durationSeconds",
    ]);
    const narrow = fitColumns(columns, 356);
    expect(narrow.reduce((total, column) => total + column.width, 0)).toBe(356);
    expect(fitColumns(columns, 814)).toEqual(columns.filter(({ visible }) => visible));
    expect(columns.find(({ id }) => id === "title")?.width).toBe(200);
  });
});
