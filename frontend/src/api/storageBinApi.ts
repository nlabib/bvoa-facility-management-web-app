import { api } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID
  ?? (import.meta.env.DEV ? "1" : undefined);

function getStorageBinsPath() {
  if (!facilityId) {
    throw new Error("VITE_FACILITY_ID must be configured for facility-scoped storage-bin access.");
  }
  return `/facilities/${encodeURIComponent(facilityId)}/storage-bins`;
}

export interface StorageBinInventoryItem {
  id: number;
  binNumber: number | null;
  lastUsedDate: string | null;
  lastWashedDate: string | null;
  linensFresh: boolean | null;
  available: boolean;
}

export function getStorageBinInventory(): Promise<StorageBinInventoryItem[]> {
  return api.get<StorageBinInventoryItem[]>(getStorageBinsPath())
    .then((response) => response.data);
}

export function markStorageBinClean(storageBinId: number): Promise<void> {
  return api.put(`${getStorageBinsPath()}/${storageBinId}/clean`)
    .then(() => undefined);
}
