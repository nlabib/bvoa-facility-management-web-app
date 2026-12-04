import { rpc } from "../services/rpc";

export interface SuspensionRule {
  reason: string;
  durationDays: number;
  durationYears?: number;
  durationMonths?: number;
  durationDaysExtra?: number;
  indefinite?: boolean;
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
  return rpc<FacilityConfiguration>("get_facility_configuration");
}

/** Saves the whole configuration; the suspension rule list replaces the stored one. */
export function updateFacilityConfiguration(
  configuration: FacilityConfiguration,
): Promise<FacilityConfiguration> {
  return rpc<FacilityConfiguration>("update_facility_configuration", {
    p_configuration: configuration,
  });
}
