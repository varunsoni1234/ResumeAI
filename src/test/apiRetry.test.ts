import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api";

vi.mock("@/lib/firebase", () => ({
  auth: { currentUser: null },
  googleProvider: null,
  isFirebaseConfigured: () => false,
}));

describe("API client resilience", () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it("retries once automatically on transient GET network failure", async () => {
    const fetchMock = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: "ok", service: "resumeai-api", database: "connected" }), {
          status: 200,
          headers: { "content-type": "application/json" },
        })
      );

    const health = await api.health();
    expect(health.status).toBe("ok");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not automatically retry mutating POST requests on failure", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockRejectedValueOnce(new TypeError("Network error"));

    await expect(
      api.submitContact({
        name: "Test",
        email: "test@example.com",
        subject: "Test",
        message: "Testing contact non-retry.",
      })
    ).rejects.toThrow("Network error");

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
