import { rpc } from "../services/rpc";

export interface StorageBinInventoryItem {
  id: number;
  binNumber: number | null;
  lastUsedDate: string | null;
  lastWashedDate: string | null;
  linensFresh: boolean | null;
  available: boolean;
}

export function getStorageBinInventory(): Promise<StorageBinInventoryItem[]> {
  return rpc<StorageBinInventoryItem[]>("list_storage_bin_inventory", {});
}

export function markStorageBinClean(storageBinId: number): Promise<void> {
  return rpc<void>("mark_storage_bin_clean", { p_storage_bin_id: storageBinId }).then(() => undefined);
}
