import { callFunction, rpc } from "../services/rpc";

export type DailyReportingCount = {
  date: string;
  reservations: number;
  checkedIn: number;
  noShows: number;
};

export type FacilityReportingSummary = {
  facilityId: number | null;
  startDate: string;
  endDate: string;
  reservationCount: number;
  acceptedCallInCount: number;
  checkedInCount: number;
  noShowCount: number;
  cancelledCount: number;
  uniqueGuestCount: number;
  stayCount: number;
  reservationCountsByStatus: Record<string, number>;
  activityCount: number;
  activityCountsByType: Record<string, number>;
  days: DailyReportingCount[];
  daysInRange: number;
  newGuestCount: number;
  stayStatistics: Statistics;
  ageStatistics: Statistics;
  activityNightsByType: Record<string, number>;
  genderBreakdown: Record<string, GenderBreakdown>;
  stayDistribution: StayDistribution[];
  returningGuestCohorts: ReturningGuestCohort[];
  surveyOrigins: SurveyOrigin[];
  suspensionFollowUp: SuspensionFollowUp;
};

export type Statistics = { mean: number | null; median: number | null; mode: number | null };
export type GenderBreakdown = Statistics & {
  unique_guests: number;
  stay_count: number;
  new_guest_count: number;
  mean_stays: number | null;
  median_stays: number | null;
  mode_stays: number | null;
  mean_age: number | null;
  median_age: number | null;
  mode_age: number | null;
};
export type StayDistribution = { bucket: string; guestCount: number; percentage: number };
export type ReturningGuestCohort = { year: number; guestCount: number };
export type SurveyOrigin = { county: string; state: string | null; guestCount: number };
export type SuspensionFollowUp = {
  guestsWhoseSuspensionEndedInRange: number;
  guestsWithNoLaterStayByPeriodEnd: number;
};

/**
 * Loads the reporting summary for the session's facility, or for `facilityId`
 * when given. The database function checks REPORT_VIEW at whichever facility
 * is requested.
 */
export function getFacilityReportingSummary(
  startDate: string,
  endDate: string,
  facilityId?: number,
) {
  return rpc<FacilityReportingSummary>("get_facility_reporting_summary", {
    p_start_date: startDate,
    p_end_date: endDate,
    ...(facilityId === undefined ? {} : { p_facility_id: facilityId }),
  });
}

/**
 * Loads one combined report for every facility where the caller has
 * REPORT_VIEW. The database determines the accessible facilities; the
 * browser never supplies a list to aggregate.
 */
export function getAllFacilitiesReportingSummary(startDate: string, endDate: string) {
  return callFunction<FacilityReportingSummary>("get_facility_reporting_summary", {
    p_facility_id: null,
    p_start_date: startDate,
    p_end_date: endDate,
  });
}
