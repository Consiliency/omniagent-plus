import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { buildIdentityPool, planRoute } from "./index.js";

interface RoutingFixture {
  readonly poolInput: Parameters<typeof buildIdentityPool>[0];
  readonly preferred: {
    readonly provider: string;
    readonly harness: string;
    readonly identityProfileId: string;
  };
}

function readRoutingFixture(): RoutingFixture {
  return JSON.parse(
    readFileSync(
      new URL(
        "../../../fixtures/coordinator/routing/fallback-cross-provider.json",
        import.meta.url,
      ),
      "utf8",
    ),
  ) as RoutingFixture;
}

describe("route planner", () => {
  it("rejects an empty identity pool", () => {
    expect(() => planRoute({ taskId: "t", identityPool: { evaluatedAt: "2026-06-30T00:00:00Z", candidates: [] } })).toThrow(/at least one candidate/);
  });
  it("removes expired classifications from every routing and account-switch decision", () => {
    const fixture = readRoutingFixture();
    const classification = { ...fixture.poolInput.classificationByProvider!.openai!, routingAction: {
      ...fixture.poolInput.classificationByProvider!.openai!.routingAction, sameProviderAccountSwitch: "allowed_by_policy" as const,
    } };
    for (const unavailable of [false, true]) {
      const identityPool = buildIdentityPool({ ...fixture.poolInput, now: "2027-01-01T00:00:00Z", classificationByProvider: { openai: classification },
        statuses: fixture.poolInput.statuses?.map((status) => ({ ...status, activeSessions: unavailable && status.provider === "openai" ? 2 : status.activeSessions })),
      });
      const planned = planRoute({ taskId: "t", identityPool, preferredProvider: "openai", preferredHarness: "codex", latestClassification: classification,
        portability: { level: "high", score: 1, migrateAcrossProviders: true, reasons: [] },
      });
      expect(planned.decision.fallbackUsed).toBe(false);
      expect(planned.decision.routeReason).toBe("capability_fit");
      expect(planned.decision.cooldownState?.sameProviderAccountSwitch).toBe("forbidden");
      expect(planned.decision.launchGate?.action).toBe(unavailable ? "blocked" : "allowed");
    }
  });
  it("rejects unknown and contradictory preferred tuples instead of substituting an override", () => {
    const identityPool = buildIdentityPool(readRoutingFixture().poolInput);
    expect(() => planRoute({ taskId: "t", identityPool, preferredIdentityProfileId: "missing" })).toThrow(/preferred/);
    expect(() => planRoute({ taskId: "t", identityPool, preferredIdentityProfileId: "profile-google-primary", preferredProvider: "openai" })).toThrow(/preferred/);
    expect(() => planRoute({ taskId: "t", identityPool, preferredHarness: "claude-code" })).toThrow(/preferred/);
  });
  it("allows expired reset-bound preferences despite stale adaptive classifications", () => {
    const fixture = readRoutingFixture();
    const identityPool = buildIdentityPool({ ...fixture.poolInput, now: "2027-01-01T00:00:00Z" });
    const planned = planRoute({ taskId: "t", identityPool, preferredIdentityProfileId: fixture.preferred.identityProfileId, preferredProvider: "openai", preferredHarness: "codex" });
    expect(planned.decision.launchGate?.action).toBe("allowed");
    expect(planned.decision.fallbackUsed).toBe(false);
  });
  it("routes high-portability work to another provider family when policy allows", () => {
    const fixture = readRoutingFixture();
    const identityPool = buildIdentityPool(fixture.poolInput);

    const planned = planRoute({
      taskId: "task-high-portability",
      identityPool,
      preferredProvider: "openai",
      preferredHarness: "codex",
      preferredIdentityProfileId: fixture.preferred.identityProfileId,
      latestClassification: fixture.poolInput.classificationByProvider?.openai,
      capabilityFitByProfileId: fixture.poolInput.capabilityFitByProfileId,
      providerHealth: fixture.poolInput.providerHealth,
      portabilityInput: {
        handoffEvidence: true,
        worktreeLease: {
          id: "lease-1",
          fencingToken: "token-1",
          repoId: "ViperJuice/omniagent-plus",
          path: "/mnt/workspace/worktrees/omniagent-plus-main",
          branchName: "main",
          mode: "exclusive_write",
          holder: {
            processId: 1234,
            host: "local",
          },
          acquiredAt: "2026-06-30T00:00:00.000Z",
          renewedAt: "2026-06-30T00:00:00.000Z",
          expiresAt: "2026-06-30T01:00:00.000Z",
          dirtyState: "clean",
        },
      },
      evidenceRefs: [
        {
          kind: "test",
          label: "fallback-cross-provider",
          path: "fixtures/coordinator/routing/fallback-cross-provider.json",
        },
      ],
    });

    expect(planned.candidate.profile.id).toBe("profile-google-primary");
    expect(planned.decision.selectedProvider).toBe("google");
    expect(planned.decision.fallbackUsed).toBe(true);
    expect(planned.decision.fallbackReason).toBe("fixed_window_usage_cap");
    expect(planned.decision.contextPortability).toBe("high");
    expect(planned.decision.launchGate?.action).toBe("allowed");
    expect(planned.decision.launchGate?.routeDecisionPersisted).toBe(false);
    expect(planned.decision.silentDowngrade).toBe(false);
  });

  it("waits for reset when the preferred provider is blocked and portability is low", () => {
    const fixture = readRoutingFixture();
    const identityPool = buildIdentityPool(fixture.poolInput);

    const planned = planRoute({
      taskId: "task-low-portability",
      identityPool,
      preferredProvider: "openai",
      preferredHarness: "codex",
      preferredIdentityProfileId: fixture.preferred.identityProfileId,
      latestClassification: fixture.poolInput.classificationByProvider?.openai,
      capabilityFitByProfileId: fixture.poolInput.capabilityFitByProfileId,
      providerHealth: fixture.poolInput.providerHealth,
      portabilityInput: {
        sessionContinuation: true,
        rawHistoryAttached: true,
        localFilesystemDependency: true,
        allowCrossProviderMigration: false,
      },
    });

    expect(planned.candidate.profile.id).toBe("profile-openai-primary");
    expect(planned.decision.fallbackUsed).toBe(false);
    expect(planned.decision.contextPortability).toBe("low");
    expect(planned.decision.launchGate?.action).toBe("wait_for_reset");
    expect(planned.decision.launchGate?.routeDecisionPersisted).toBe(false);
    expect(planned.decision.silentDowngrade).toBe(false);
  });

  it("blocks unavailable hard coordination but allows unavailable soft coordination", () => {
    const fixture = readRoutingFixture();
    const identityPool = buildIdentityPool(fixture.poolInput);
    const scope = {
      granularity: "path-set" as const,
      selector: ["packages/coordinator"],
    };

    const hard = planRoute({
      taskId: "task-hard-coordination",
      identityPool,
      preferredIdentityProfileId: "profile-google-primary",
      leaseArbitration: {
        status: "coordination_unavailable",
        mode: "hard",
        holder: "holder-a",
        scope,
      },
    });
    const soft = planRoute({
      taskId: "task-soft-coordination",
      identityPool,
      preferredIdentityProfileId: "profile-google-primary",
      leaseArbitration: {
        status: "coordination_unavailable",
        mode: "soft",
        holder: "holder-a",
        scope,
      },
    });

    expect(hard.decision.launchGate?.action).toBe("blocked");
    expect(soft.decision.launchGate?.action).toBe("allowed");
  });
});
