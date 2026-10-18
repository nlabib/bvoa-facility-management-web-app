/**
 * Facility model for the frontend.
 * Mirrors the backend Facility.java.
 */
export interface Facility {
  id: number;
  name: string;
  address: string;
  dinnerCutoffTime: string;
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
}

/**
 * Storage bin model
 */
export interface StorageBin {
  id: number;
  lastUsedDate: string;
  lastWashedDate: string;
  linensFresh: boolean;
}

/**
 * Facility settings model
 */
export interface FacilitySettings {
  id: number;
  dinnerCutoffTime: string;
  activityScheduleJson: any; // JSONB from backend
  noShowRulesJson: any; // JSONB from backend
}
