import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../services/rpc", () => ({ callFunction: vi.fn() }));
import { callFunction } from "../services/rpc";
import {
  canCreateFacility,
  createFacility,
  listAccessibleFacilities,
} from "./facilitySelectionApi";

describe("facility selection RPCs", () => {
  beforeEach(() => vi.clearAllMocks());

  it("queries accessible facilities and creation capability without a selected facility", async () => {
    vi.mocked(callFunction).mockResolvedValueOnce([]).mockResolvedValueOnce(true);
    expect(await listAccessibleFacilities()).toEqual([]);
    expect(await canCreateFacility()).toBe(true);
    expect(callFunction).toHaveBeenNthCalledWith(1, "list_accessible_facilities");
    expect(callFunction).toHaveBeenNthCalledWith(2, "can_create_facility");
  });

  it("passes facility creation inputs to the RPC", async () => {
    vi.mocked(callFunction).mockResolvedValue({ id: 12, name: "Shelter", address: null });
    expect(await createFacility("Shelter", "")).toEqual({ id: 12, name: "Shelter", address: null });
    expect(callFunction).toHaveBeenCalledWith("create_facility", {
      p_name: "Shelter",
      p_address: null,
    });
  });
});
