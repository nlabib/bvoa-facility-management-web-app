import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
const upload = vi.fn();
const remove = vi.fn();
const createSignedUrl = vi.fn();
vi.mock("../services/rpc", () => ({ facilityId: 3, rpc: (...args: unknown[]) => rpc(...args) }));
vi.mock("../services/supabase", () => ({
  supabase: { storage: { from: () => ({ upload, remove, createSignedUrl }) } },
}));

const {
  documentFileProblem,
  documentStoragePath,
  deleteGuestDocument,
  getRulesAgreementStatus,
  uploadGuestDocument,
} = await import("./guestDocumentsApi");
const { deleteGuest } = await import("../features/guests/guestApi");

const file = (name: string, type: string, size = 100) =>
  new File([new Uint8Array(size)], name, { type });

describe("guest documents", () => {
  beforeEach(() => {
    rpc.mockReset();
    upload.mockReset().mockResolvedValue({ error: null });
    remove.mockReset().mockResolvedValue({ error: null });
    createSignedUrl.mockReset();
  });

  it("stores files in the facility and guest folder the Storage policies expect", () => {
    expect(documentStoragePath(3, 41, "RULES_AGREEMENT", "Scan.PDF", "abc")).toBe(
      "3/41/rules_agreement/abc.pdf",
    );
    expect(documentStoragePath(3, 41, "PHOTO", "photo", "abc")).toBe("3/41/photo/abc");
  });

  it("accepts PDFs only for the rules agreement and rejects large files", () => {
    expect(documentFileProblem("RULES_AGREEMENT", file("a.pdf", "application/pdf"))).toBeNull();
    expect(documentFileProblem("PHOTO", file("a.pdf", "application/pdf"))).toMatch(/photo/);
    expect(documentFileProblem("PHOTO", file("a.png", "image/png", 11 * 1024 * 1024))).toMatch(
      /10 MB/,
    );
  });

  it("uploads, records the file and deletes the one it replaced", async () => {
    const document = { id: 1, kind: "PHOTO" };
    rpc.mockResolvedValue({ document, replacedPath: "3/41/photo/old.png" });
    await expect(uploadGuestDocument(41, "PHOTO", file("me.png", "image/png"))).resolves.toBe(
      document,
    );
    const path = upload.mock.calls[0][0] as string;
    expect(path).toMatch(/^3\/41\/photo\/[0-9a-f-]+\.png$/);
    expect(rpc).toHaveBeenCalledWith("save_guest_document", {
      p_guest_id: 41,
      p_kind: "PHOTO",
      p_storage_path: path,
      p_file_name: "me.png",
      p_content_type: "image/png",
      p_size_bytes: 100,
    });
    expect(remove).toHaveBeenCalledWith(["3/41/photo/old.png"]);
  });

  it("removes the uploaded file if the database refuses it", async () => {
    rpc.mockRejectedValue(new Error("Forbidden"));
    await expect(uploadGuestDocument(41, "PHOTO", file("me.png", "image/png"))).rejects.toThrow(
      "Forbidden",
    );
    expect(remove).toHaveBeenCalledWith([upload.mock.calls[0][0]]);
  });

  it("doesn't record anything when the upload fails", async () => {
    upload.mockResolvedValue({ error: { message: "new row violates row-level security" } });
    await expect(uploadGuestDocument(41, "PHOTO", file("me.png", "image/png"))).rejects.toThrow(
      /could not be uploaded/,
    );
    expect(rpc).not.toHaveBeenCalled();
  });

  it("deletes the record, then the file", async () => {
    rpc.mockResolvedValue({ deletedPath: "3/41/photo/a.png" });
    await deleteGuestDocument(9);
    expect(rpc).toHaveBeenCalledWith("delete_guest_document", { p_document_id: 9 });
    expect(remove).toHaveBeenCalledWith(["3/41/photo/a.png"]);
  });

  it("deletes a deleted guest's files from Storage", async () => {
    rpc.mockImplementation((name: string) =>
      Promise.resolve(
        name === "list_guest_documents" ? [{ storagePath: "3/41/photo/a.png" }] : null,
      ),
    );
    await deleteGuest(41);
    expect(rpc).toHaveBeenCalledWith("delete_guest", { p_guest_id: 41 });
    expect(remove).toHaveBeenCalledWith(["3/41/photo/a.png"]);
  });

  it("asks which listed guests have a signed rules agreement", async () => {
    rpc.mockResolvedValue([41]);
    await expect(getRulesAgreementStatus([41, 42])).resolves.toEqual([41]);
    expect(rpc).toHaveBeenCalledWith("list_rules_agreement_status", { p_guest_ids: [41, 42] });
    rpc.mockClear();
    await expect(getRulesAgreementStatus([])).resolves.toEqual([]);
    expect(rpc).not.toHaveBeenCalled();
  });
});
