/**
 * Facility model for the frontend.
 * Mirrors the backend Facility.java.
 */
export interface Facility {
  id: number;
  name: string;
  address: string;
  roomAssignmentEnabled: boolean;
  binCount: number;

  // Guest types supported by this facility
  guestTypesEnabled: string[];

  // Nested models
  rooms: Room[];
  bins: StorageBin[];
  settings: FacilitySettings;
}

/**
 * Room model
 */
export interface Room {
  id: number;
  name: string;
  gender?: string;
  capacity: number;
  beds: Bed[];
}

/**
 * Bed model
 */
export interface Bed {
  id: number;
  guestTypeAllowed: string;
  reservedCutoffTime: string;
  bedNumber: number;
  disabilityAccessible: boolean;
  tags: Tag[];
}

/**
 * Storage bin model
 */
export interface StorageBin {
  id: number;
  lastUsedDate: string;
  lastWashedDate: string;
  linensFresh: boolean;
  binNumber: number;
  tags: Tag[];
  assignedGuest?: Guest; // optional until check-in
}

/**
 * Facility settings model
 */
export interface FacilitySettings {
  id: number;
  dinnerCutoffTime: string;
  activityScheduleJson: unknown; // JSONB from backend
  noShowRulesJson: unknown; // JSONB from backend
}

/**
 * Tag model
 */
export interface Tag {
  id: number;
  name: string;
  description?: string;
}

/**
 * Minimal guest profile used for a storage-bin assignment.
 */
export interface Guest {
  id: number;
  name: string;
}
