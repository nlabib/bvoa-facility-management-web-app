import { rpc } from "../services/rpc";

export type DailyReportingCount = {
  date: string;
  reservations: number;
  checkedIn: number;
  noShows: number;
};

export type FacilityReportingSummary = {
  facilityId: number;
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
};

export function getFacilityReportingSummary(startDate: string, endDate: string) {
  return rpc<FacilityReportingSummary>("get_facility_reporting_summary", {
    p_start_date: startDate,
    p_end_date: endDate,
  });
}
