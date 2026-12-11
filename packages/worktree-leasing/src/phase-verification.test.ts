import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { worktreeInterfaceFreezeGate } from "./index.js";

function readFixture<T>(path: string): T {
  return JSON.parse(
    readFileSync(new URL(path, import.meta.url), "utf8"),
  ) as T;
}

describe("phase verification", () => {
  it("maps every fixture-backed lock, placement, cleanup, stale recovery, and race case to the frozen WORKTREE gate", () => {
    const leaseFixture = readFixture<{
      readonly gate: string;
    }>("../../../fixtures/worktree/leases/lease-cases.json");
    const placementFixture = readFixture<{
      readonly gate: string;
    }>("../../../fixtures/worktree/placement/placement-cases.json");
    const recoveryFixture = readFixture<{
      readonly gate: string;
    }>("../../../fixtures/worktree/recovery/recovery-cases.json");
    const cleanupFixture = readFixture<{
      readonly gate: string;
      readonly cases: Array<{
        readonly expectedReason: string;
      }>;
    }>("../../../fixtures/worktree/cleanup/cleanup-cases.json");
    const raceFixture = readFixture<{
      readonly gate: string;
      readonly resourceId: string;
    }>("../../../fixtures/worktree/races/race-cases.json");

    expect(
      new Set([
        leaseFixture.gate,
        placementFixture.gate,
        recoveryFixture.gate,
        cleanupFixture.gate,
        raceFixture.gate,
      ]),
    ).toEqual(new Set([worktreeInterfaceFreezeGate]));

    expect(cleanupFixture.cases.map((entry) => entry.expectedReason)).toContain(
      "dirty_worktree",
    );
    expect(raceFixture.resourceId).toContain("race");
  });
});
