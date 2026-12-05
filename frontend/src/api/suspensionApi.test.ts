import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("../services/rpc", () => ({ facilityId: 1, rpc: (...args: unknown[]) => rpc(...args) }));

const { formatSuspensionDate, getSuspendedGuests } = await import("./suspensionApi");

describe("suspended guests quick view", () => {
  beforeEach(() => rpc.mockReset());

  it("loads everyone suspended at the selected facility", async () => {
    const suspended = [
      {
        guest: { id: 7, name: "A B" },
        reason: "Fighting",
        startsOn: "2026-12-01",
        returnsOn: null,
      },
    ];
    rpc.mockResolvedValue(suspended);
    await expect(getSuspendedGuests()).resolves.toEqual(suspended);
    expect(rpc).toHaveBeenCalledWith("list_suspended_guests");
  });

  it("shows indefinite suspensions as Indefinite", () => {
    expect(formatSuspensionDate(null)).toBe("Indefinite");
    expect(formatSuspensionDate("2026-12-25")).toBe("Dec 25, 2026");
  });
});
