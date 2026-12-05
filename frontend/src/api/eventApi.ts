import { rpc } from "../services/rpc";

export type AttendanceMode = "AUTOMATIC" | "MANUAL";
export interface FacilityEvent {
  id: number;
  name: string;
  active: boolean;
  daysOfWeek: number[];
  attendanceMode: AttendanceMode;
  scheduledTime: string | null;
}
export type FacilityEventInput = Omit<FacilityEvent, "id">;

export const getFacilityEvents = () => rpc<FacilityEvent[]>("list_facility_events");
export const getActiveAttendanceEvents = (date: string) =>
  rpc<FacilityEvent[]>("list_active_manual_events", { p_date: date });
export const createFacilityEvent = (event: FacilityEventInput) =>
  rpc<FacilityEvent>("create_facility_event", { p_event: event });
export const updateFacilityEvent = (id: number, event: FacilityEventInput) =>
  rpc<FacilityEvent>("update_facility_event", { p_event_id: id, p_event: event });
export const deleteFacilityEvent = (id: number) =>
  rpc<void>("delete_facility_event", { p_event_id: id }).then(() => undefined);
