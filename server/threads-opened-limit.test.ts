import { describe, expect, it } from "vitest";

import {
  DEFAULT_MAX_THREADS_OPENED_PER_TURN,
  configuredMaxThreadsOpenedPerTurn,
  envMaxThreadsOpenedPerTurn,
  maxThreadsOpenedPerTurn,
} from "./threads-opened-limit.ts";

describe("maxThreadsOpenedPerTurn", () => {
  it("defaults to 50", () => {
    expect(DEFAULT_MAX_THREADS_OPENED_PER_TURN).toBe(50);
    expect(maxThreadsOpenedPerTurn({}, {})).toBe(50);
    expect(configuredMaxThreadsOpenedPerTurn(undefined)).toBe(50);
  });

  it("uses a saved config value", () => {
    expect(maxThreadsOpenedPerTurn({ threads: { maxOpenedPerTurn: 12 } }, {})).toBe(12);
    expect(maxThreadsOpenedPerTurn({ threads: { maxOpenedPerTurn: 1 } }, {})).toBe(1);
    expect(maxThreadsOpenedPerTurn({ threads: { maxOpenedPerTurn: 200 } }, {})).toBe(200);
  });

  it("lets OMB_MAX_THREADS_OPENED_PER_TURN win over config and the default", () => {
    expect(maxThreadsOpenedPerTurn({}, { OMB_MAX_THREADS_OPENED_PER_TURN: "7" })).toBe(7);
    expect(maxThreadsOpenedPerTurn({ threads: { maxOpenedPerTurn: 12 } }, { OMB_MAX_THREADS_OPENED_PER_TURN: " 3 " })).toBe(3);
    expect(envMaxThreadsOpenedPerTurn({ OMB_MAX_THREADS_OPENED_PER_TURN: "50" })).toBe(50);
  });

  it("ignores an env value that is not a positive integer and falls back", () => {
    for (const bad of ["", "0", "-1", "1.5", "five", "50threads"]) {
      expect(envMaxThreadsOpenedPerTurn({ OMB_MAX_THREADS_OPENED_PER_TURN: bad }), bad).toBeUndefined();
      expect(maxThreadsOpenedPerTurn({ threads: { maxOpenedPerTurn: 8 } }, { OMB_MAX_THREADS_OPENED_PER_TURN: bad })).toBe(8);
      expect(maxThreadsOpenedPerTurn({}, { OMB_MAX_THREADS_OPENED_PER_TURN: bad })).toBe(50);
    }
  });

  it("falls back to 50 when the saved value is outside 1-200", () => {
    for (const bad of [0, -1, 201, 1.5, "12"]) {
      expect(configuredMaxThreadsOpenedPerTurn(bad), String(bad)).toBe(50);
    }
  });
});
