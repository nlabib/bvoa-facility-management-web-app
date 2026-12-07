import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("../../services/rpc", () => ({ facilityId: 1, rpc: (...args: unknown[]) => rpc(...args) }));

const { GUEST_SEARCH_RESULT_LIMIT, getGuestPage, searchGuests, getMergeSurveyConflicts, mergeGuest } =
  await import("./guestApi");

const emptyPage = { content: [], page: { size: 0, number: 0, totalElements: 0, totalPages: 0 } };

describe("guest search result limit", () => {
  beforeEach(() => {
    rpc.mockReset();
    rpc.mockResolvedValue(emptyPage);
  });

  it("limits quick guest searches to 15 matches", async () => {
    expect(GUEST_SEARCH_RESULT_LIMIT).toBe(15);
    await searchGuests("smith");
    expect(rpc).toHaveBeenCalledWith("search_guests", {
      p_facility_id: 1,
      p_name: "smith",
      p_page: 0,
      p_size: 15,
    });
  });

  it("does not limit the Guest Profile search page, which pages through every match", async () => {
    await getGuestPage("smith", 2, 50);
    expect(rpc).toHaveBeenCalledWith("search_guests", {
      p_facility_id: 1,
      p_name: "smith",
      p_page: 2,
      p_size: 50,
    });
  });
});

describe("guest merge API", () => {
  beforeEach(() => {
    rpc.mockReset();
  });

  it("loads conflicts for the selected source and target", async () => {
    const conflicts = [{ facilityId: 12, source: { id: 21 }, target: { id: 22 } }];
    rpc.mockResolvedValue(conflicts);
    await expect(getMergeSurveyConflicts(3, 4)).resolves.toEqual(conflicts);
    expect(rpc).toHaveBeenCalledWith("get_guest_merge_survey_conflicts", {
      p_source_guest_id: 3,
      p_target_guest_id: 4,
    });
  });

  it("submits the survey selected for each facility with the merge", async () => {
    const keptGuest = { id: 4, name: "Guest" };
    rpc.mockResolvedValue(keptGuest);
    await expect(mergeGuest(3, 4, { "12": 21, "13": 32 })).resolves.toEqual(keptGuest);
    expect(rpc).toHaveBeenCalledWith("merge_guest", {
      p_source_guest_id: 3,
      p_target_guest_id: 4,
      p_survey_choices: { "12": 21, "13": 32 },
    });
  });

  it("propagates a rejected merge to the confirmation dialog", async () => {
    const error = new Error("Merge rejected");
    rpc.mockRejectedValue(error);
    await expect(mergeGuest(3, 4, {})).rejects.toBe(error);
  });
});
