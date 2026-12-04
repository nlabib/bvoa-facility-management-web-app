import { rpc } from "../services/rpc";

export interface StorageBinInventoryItem {
  id: number;
  binNumber: number | null;
  lastUsedDate: string | null;
  lastWashedDate: string | null;
  linensFresh: boolean | null;
  available: boolean;
  programId: number | null;
  programName: string | null;
}

export interface StorageBinProgramOption {
  id: number;
  displayName: string;
  enabled: boolean;
  allocatedBins: number;
}

export function getStorageBinInventory(): Promise<StorageBinInventoryItem[]> {
  return rpc<StorageBinInventoryItem[]>("list_storage_bin_inventory", {});
}

export function listBinProgramOptions(): Promise<StorageBinProgramOption[]> {
  return rpc<StorageBinProgramOption[]>("list_bin_program_options", {});
}

export function assignStorageBinProgram(
  storageBinId: number,
  programId: number | null,
): Promise<void> {
  return rpc<void>("assign_storage_bin_program", {
    p_storage_bin_id: storageBinId,
    p_program_id: programId,
  }).then(() => undefined);
}

export function setPartnerProgramBinAllocation(
  programId: number,
  binIds: number[],
  allocatedBins: number,
): Promise<void> {
  return rpc<void>("set_partner_program_bin_allocations", {
    p_program_id: programId,
    p_bin_ids: binIds,
    p_allocated_bins: allocatedBins,
  }).then(() => undefined);
}

export function markStorageBinClean(storageBinId: number): Promise<void> {
  return rpc<void>("mark_storage_bin_clean", { p_storage_bin_id: storageBinId }).then(
    () => undefined,
  );
}

export function markAllAvailableStorageBinsClean(): Promise<number> {
  return rpc<number>("mark_all_available_storage_bins_clean");
}
