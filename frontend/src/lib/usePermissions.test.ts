import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("../services/rpc", () => ({ facilityId: 1, rpc: (...args: unknown[]) => rpc(...args) }));

const { getMyPermissions } = await import("../api/permissionsApi");
const { permissionChecker } = await import("./usePermissions");

describe("permission-aware UI", () => {
  beforeEach(() => rpc.mockReset());

  it("loads the signed-in staff member's permissions for the selected facility", async () => {
    rpc.mockResolvedValue(["GUEST_READ"]);
    await expect(getMyPermissions()).resolves.toEqual(["GUEST_READ"]);
    expect(rpc).toHaveBeenCalledWith("list_my_permissions");
  });

  it("allows only granted permissions", () => {
    const can = permissionChecker(["GUEST_READ", "REPORT_VIEW"]);
    expect(can("GUEST_READ")).toBe(true);
    expect(can("GUEST_UPDATE")).toBe(false);
  });

  it("allows when any of several permissions is granted", () => {
    const can = permissionChecker(["SURVEY_READ"]);
    expect(can("SURVEY_ADMINISTER", "SURVEY_READ")).toBe(true);
  });

  it("allows nothing until permissions have loaded", () => {
    expect(permissionChecker(undefined)("GUEST_READ")).toBe(false);
  });

  it("shows everything if the permission list can't be loaded", () => {
    expect(permissionChecker(undefined, true)("GUEST_UPDATE")).toBe(true);
  });
});
