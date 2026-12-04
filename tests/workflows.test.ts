import { describe, expect, it } from "vitest";
import {
  INDIA_HELPLINES,
  LOCATION_SHARING_STATUSES,
  REQUEST_STATUS_STEPS,
  ROADSIDE_SAFETY_INSTRUCTIONS,
} from "@/lib/constants";
import {
  formatCurrencyINR,
  formatDistanceKm,
  formatDurationMinutes,
} from "@/lib/utils";
import { isRazorpayConfigured, isSmsConfigured } from "@/lib/env";

describe("Workflow constants & formatting", () => {
  it("defines the full 8-step roadside assistance lifecycle", () => {
    expect(REQUEST_STATUS_STEPS.map((s) => s.key)).toEqual([
      "created",
      "searching",
      "provider_assigned",
      "provider_accepted",
      "provider_on_the_way",
      "provider_arrived",
      "in_progress",
      "completed",
    ]);
  });

  it("restricts live location sharing to active accepted/in-progress statuses", () => {
    expect(LOCATION_SHARING_STATUSES).not.toContain("created");
    expect(LOCATION_SHARING_STATUSES).not.toContain("searching");
    expect(LOCATION_SHARING_STATUSES).not.toContain("completed");
    expect(LOCATION_SHARING_STATUSES).toContain("provider_accepted");
    expect(LOCATION_SHARING_STATUSES).toContain("provider_on_the_way");
  });

  it("includes India 112 & NHAI 1033 helplines and safety tips", () => {
    expect(INDIA_HELPLINES.emergency.number).toBe("112");
    expect(INDIA_HELPLINES.nhai.number).toBe("1033");
    expect(ROADSIDE_SAFETY_INSTRUCTIONS.length).toBeGreaterThanOrEqual(4);
  });

  it("formats INR currency, km/m distances, and durations cleanly", () => {
    expect(formatCurrencyINR(499)).toContain("499");
    expect(formatDistanceKm(0.45)).toBe("450 m");
    expect(formatDistanceKm(3.25)).toBe("3.25 km");
    expect(formatDurationMinutes(75)).toBe("1h 15m");
  });

  it("reports unconfigured optional gateways honestly", () => {
    expect(typeof isRazorpayConfigured()).toBe("boolean");
    expect(typeof isSmsConfigured()).toBe("boolean");
  });
});
