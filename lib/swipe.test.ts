import { describe, expect, it } from "vitest";
import { swipeAxis, swipeEndAction, swipeOffset } from "./swipe";

describe("set row swipe", () => {
  it("lets a vertical finger keep scrolling", () => {
    expect(swipeAxis(0, 0)).toBe("undecided");
    expect(swipeAxis(4, 8)).toBe("undecided");
    expect(swipeAxis(6, 28)).toBe("v");
    expect(swipeAxis(-30, 8)).toBe("h");
  });

  it("reveals delete, and a full swipe deletes", () => {
    expect(swipeOffset(0, -40, 320)).toBe(-40);
    expect(swipeOffset(0, 20, 320)).toBe(0);
    expect(swipeOffset(-90, -400, 320)).toBe(-320);
    expect(swipeEndAction(-40, 320)).toBe("close");
    expect(swipeEndAction(-70, 320)).toBe("open");
    expect(swipeEndAction(-176, 320)).toBe("delete");
    expect(swipeEndAction(-320, 320)).toBe("delete");
  });
});
