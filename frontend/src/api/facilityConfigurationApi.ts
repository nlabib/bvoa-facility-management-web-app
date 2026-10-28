import { api } from "../services/api";

const facilityId = import.meta.env.VITE_FACILITY_ID
  ?? (import.meta.env.DEV ? "1" : undefined);

function getConfigurationPath() {
  if (!facilityId) throw new Error("VITE_FACILITY_ID must be configured for facility configuration.");
  return `/facilities/${encodeURIComponent(facilityId)}/configuration`;
}

export interface SuspensionRule {
  reason: string;
  durationDays: number;
}

export interface FacilityConfiguration {
  name: string;
  address: string | null;
  binCount: number | null;
  /** HH:MM, or null when no cutoff is set. */
  dinnerCutoffTime: string | null;
  suspensionRules: SuspensionRule[];
}

export function getFacilityConfiguration(): Promise<FacilityConfiguration> {
  return api.get<FacilityConfiguration>(getConfigurationPath()).then((response) => response.data);
}

/** Saves the whole configuration; the suspension rule list replaces the stored one. */
export function updateFacilityConfiguration(configuration: FacilityConfiguration): Promise<FacilityConfiguration> {
  return api.put<FacilityConfiguration>(getConfigurationPath(), configuration).then((response) => response.data);
}
