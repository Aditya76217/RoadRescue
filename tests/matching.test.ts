import { describe, expect, it } from "vitest";
import {
  calculateHaversineKm,
  computeMatchScore,
  rankEligibleProviders,
  type ProviderCandidate,
} from "@/lib/geo/haversine";

describe("Haversine geographical distance (R = 6371 km)", () => {
  it("returns 0 for identical coordinates", () => {
    const p = { latitude: 18.5204, longitude: 73.8567 };
    expect(calculateHaversineKm(p, p)).toBe(0);
  });

  it("computes accurate straight-line distance between Shivajinagar Pune and Wakad", () => {
    const shivajinagar = { latitude: 18.5308, longitude: 73.8475 };
    const wakad = { latitude: 18.5987, longitude: 73.7617 };
    const dist = calculateHaversineKm(shivajinagar, wakad);
    expect(dist).toBeGreaterThan(11);
    expect(dist).toBeLessThan(12.5);
  });

  it("computes accurate great-circle distance between Mumbai and Pune", () => {
    const mumbai = { latitude: 19.076, longitude: 72.8777 };
    const pune = { latitude: 18.5204, longitude: 73.8567 };
    const dist = calculateHaversineKm(mumbai, pune);
    expect(dist).toBeGreaterThan(115);
    expect(dist).toBeLessThan(125);
  });
});

describe("Nearest-provider matching and failover ranking", () => {
  const breakdown = { latitude: 18.559, longitude: 73.7868 }; // Baner, Pune

  const candidates: ProviderCandidate[] = [
    {
      providerId: "prov-unverified",
      businessName: "Unverified Garage",
      latitude: 18.56,
      longitude: 73.787,
      ratingAvg: 5.0,
      completedJobs: 10,
      serviceRadiusKm: 25,
      verificationStatus: "pending",
      isAvailable: true,
      offeredCategories: ["mechanic", "tyre_repair"],
    },
    {
      providerId: "prov-offline",
      businessName: "Offline Mechanic",
      latitude: 18.56,
      longitude: 73.787,
      ratingAvg: 5.0,
      completedJobs: 20,
      serviceRadiusKm: 25,
      verificationStatus: "verified",
      isAvailable: false,
      offeredCategories: ["mechanic"],
    },
    {
      providerId: "prov-busy",
      businessName: "Busy Mechanic",
      latitude: 18.561,
      longitude: 73.788,
      ratingAvg: 4.9,
      completedJobs: 15,
      serviceRadiusKm: 25,
      verificationStatus: "verified",
      isAvailable: true,
      hasActiveJob: true,
      offeredCategories: ["mechanic"],
    },
    {
      providerId: "prov-near-good",
      businessName: "Baner Auto Rescue",
      latitude: 18.565,
      longitude: 73.792,
      ratingAvg: 4.8,
      completedJobs: 42,
      serviceRadiusKm: 20,
      verificationStatus: "verified",
      isAvailable: true,
      offeredCategories: ["mechanic", "battery"],
    },
    {
      providerId: "prov-far-top",
      businessName: "Hinjewadi Highway Towing",
      latitude: 18.591,
      longitude: 73.738,
      ratingAvg: 5.0,
      completedJobs: 50,
      serviceRadiusKm: 30,
      verificationStatus: "verified",
      isAvailable: true,
      offeredCategories: ["mechanic", "towing"],
    },
    {
      providerId: "prov-out-of-radius",
      businessName: "Mumbai Towing",
      latitude: 19.076,
      longitude: 72.877,
      ratingAvg: 5.0,
      completedJobs: 100,
      serviceRadiusKm: 25,
      verificationStatus: "verified",
      isAvailable: true,
      offeredCategories: ["mechanic"],
    },
  ];

  it("filters out unverified, offline, busy, and out-of-radius providers", () => {
    const ranked = rankEligibleProviders(breakdown, "mechanic", candidates);
    const ids = ranked.map((r) => r.providerId);
    expect(ids).toEqual(["prov-near-good", "prov-far-top"]);
  });

  it("fails over to the next eligible provider when the first rejects", () => {
    const rankedAfterReject = rankEligibleProviders(
      breakdown,
      "mechanic",
      candidates,
      ["prov-near-good"]
    );
    expect(rankedAfterReject).toHaveLength(1);
    expect(rankedAfterReject[0].providerId).toBe("prov-far-top");
  });

  it("filters accurately by requested service category", () => {
    const towing = rankEligibleProviders(breakdown, "towing", candidates);
    expect(towing).toHaveLength(1);
    expect(towing[0].providerId).toBe("prov-far-top");
  });

  it("balances distance and rating in composite match score", () => {
    expect(computeMatchScore(2, 5)).toBeLessThan(computeMatchScore(2, 3.5));
  });
});
