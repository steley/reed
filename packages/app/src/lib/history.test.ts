// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { isArticleHistoryState, leaveArticleEntry, pushArticleEntry } from "./history.ts";

function fakeHistory(initialState: unknown = null) {
  const states: unknown[] = [initialState];
  const history = {
    get state() {
      return states.at(-1);
    },
    pushState: vi.fn((state: unknown) => {
      states.push(state);
    }),
    replaceState: vi.fn((state: unknown) => {
      states[states.length - 1] = state;
    }),
    back: vi.fn(() => {
      if (states.length > 1) states.pop();
    }),
  };
  return { history, states };
}

describe("mobile article back navigation", () => {
  it("does not push on desktop widths", () => {
    const { history, states } = fakeHistory();
    pushArticleEntry(false, history);
    expect(states).toHaveLength(1);
    expect(leaveArticleEntry(history)).toBe(false);
  });

  it("pushes one entry on mobile and steps back through it", () => {
    const { history, states } = fakeHistory();
    pushArticleEntry(true, history);
    expect(states).toHaveLength(2);
    expect(isArticleHistoryState(history.state)).toBe(true);
    expect(leaveArticleEntry(history)).toBe(true);
    expect(states).toHaveLength(1);
    expect(isArticleHistoryState(history.state)).toBe(false);
  });

  it("repurposes a stale article entry instead of stacking two", () => {
    const { history, states } = fakeHistory({ reedArticle: true });
    pushArticleEntry(true, history);
    expect(history.replaceState).toHaveBeenCalledOnce();
    expect(states).toHaveLength(2);
    expect(isArticleHistoryState(states[0])).toBe(false);
    expect(isArticleHistoryState(states[1])).toBe(true);
  });

  it("does not navigate back when no article entry is present", () => {
    const { history } = fakeHistory();
    expect(leaveArticleEntry(history)).toBe(false);
    expect(history.back).not.toHaveBeenCalled();
  });
});
