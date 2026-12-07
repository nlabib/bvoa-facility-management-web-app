import { facilityId, rpc } from "../../services/rpc";
import { listGuestDocuments, removeGuestDocumentFiles } from "../../api/guestDocumentsApi";

export interface Guest {
  id: number;
  name: string;
  firstName?: string | null;
  preferredName?: string | null;
  middleNames?: string | null;
  lastName?: string | null;
  dateOfBirth?: string | null;
  gender?: string | null;
  disabilityAffectsMovement: boolean;
  mobilityDisabilityDetails?: string | null;
  profilePhotoUrl?: string | null;
  assignedRoom?: string | null;
}

export interface EmergencyContact {
  id: number;
  name: string;
  relationship?: string | null;
  phoneNumber?: string | null;
  email?: string | null;
  primary: boolean;
}

export interface CreateEmergencyContactInput {
  name: string;
  relationship?: string | null;
  phoneNumber?: string | null;
  email?: string | null;
  primary: boolean;
}

export interface CreateGuestInput {
  firstName: string;
  preferredName?: string | null;
  middleNames?: string | null;
  lastName: string;
  gender?: string | null;
}

export type UpdateGuestInput = Omit<Guest, "id" | "name">;

/** Spring Data's JSON representation for a paginated endpoint (VIA_DTO mode). */
interface PageResponse<T> {
  content: T[];
  page: { size: number; number: number; totalElements: number; totalPages: number };
}

/** One page of guests plus the totals needed for pagination controls. */
export interface GuestPage {
  guests: Guest[];
  /** Zero-based page index. */
  page: number;
  pageSize: number;
  totalPages: number;
  totalGuests: number;
}

function toGuestPage(response: PageResponse<Guest>): GuestPage {
  return {
    guests: response.content,
    page: response.page.number,
    pageSize: response.page.size,
    totalPages: response.page.totalPages,
    totalGuests: response.page.totalElements,
  };
}

/** Lists guests, or searches them when a name is given; the API allows up to 100 per page. */
export function getGuestPage(name: string | null, page: number, size: number, suspendedOnly = false): Promise<GuestPage> {
  const call =
    suspendedOnly
      ? rpc<PageResponse<Guest>>("search_suspended_guests", { p_name: name, p_page: page, p_size: size })
      : name === null
      ? rpc<PageResponse<Guest>>("list_guests", {
          p_facility_id: facilityId,
          p_page: page,
          p_size: size,
        })
      : rpc<PageResponse<Guest>>("search_guests", {
          p_facility_id: facilityId,
          p_name: name,
          p_page: page,
          p_size: size,
        });
  return call.then((response) => toGuestPage(response));
}

/**
 * Most screens search guests to pick one (call-in, guest list, attendance), so they
 * show at most this many matches. The Guest Profile search page pages through every
 * match with getGuestPage instead and is not limited.
 */
export const GUEST_SEARCH_RESULT_LIMIT = 15;

/** The first GUEST_SEARCH_RESULT_LIMIT guests whose names match. */
export function searchGuests(name: string): Promise<Guest[]> {
  return rpc<PageResponse<Guest>>("search_guests", {
    p_facility_id: facilityId,
    p_name: name,
    p_page: 0,
    p_size: GUEST_SEARCH_RESULT_LIMIT,
  }).then((response) => response.content);
}

export function getGuests(): Promise<Guest[]> {
  return rpc<PageResponse<Guest>>("list_guests", {
    p_facility_id: facilityId,
    p_page: 0,
    p_size: 100,
  }).then((response) => response.content);
}

export function getGuest(id: number): Promise<Guest> {
  return rpc<Guest>("get_guest", { p_guest_id: id });
}

export function createGuest(guest: CreateGuestInput): Promise<Guest> {
  return rpc<Guest>("create_guest", { p_guest: guest });
}

export function updateGuest(id: number, guest: UpdateGuestInput): Promise<Guest> {
  return rpc<Guest>("update_guest", { p_guest_id: id, p_guest: guest });
}

export async function deleteGuest(id: number): Promise<void> {
  // The guest's document records are removed with the profile; remember the
  // files first so they can be deleted from Storage too.
  const documents = await listGuestDocuments(id).catch(() => []);
  await rpc<void>("delete_guest", { p_guest_id: id });
  await removeGuestDocumentFiles(documents).catch(() => undefined);
}

export function getPotentialDuplicates(id: number): Promise<Guest[]> {
  return rpc<Guest[]>("list_potential_duplicates", { p_guest_id: id });
}

export function getEmergencyContacts(id: number): Promise<EmergencyContact[]> {
  return rpc<EmergencyContact[]>("list_emergency_contacts", { p_guest_id: id });
}

export function createEmergencyContact(
  id: number,
  contact: CreateEmergencyContactInput,
): Promise<EmergencyContact> {
  return rpc<EmergencyContact>("create_emergency_contact", { p_guest_id: id, p_contact: contact });
}

export function updateEmergencyContact(
  guestId: number,
  contactId: number,
  contact: CreateEmergencyContactInput,
): Promise<EmergencyContact> {
  return rpc<EmergencyContact>("update_emergency_contact", {
    p_guest_id: guestId,
    p_contact_id: contactId,
    p_contact: contact,
  });
}

export function deleteEmergencyContact(guestId: number, contactId: number): Promise<void> {
  return rpc<void>("delete_emergency_contact", {
    p_guest_id: guestId,
    p_contact_id: contactId,
  }).then(() => undefined);
}

export type MergeSurveyConflict = {
  facilityId: number;
  facilityName: string;
  source: { id: number; responses: Record<string, unknown>; updatedAt: string };
  target: { id: number; responses: Record<string, unknown>; updatedAt: string };
};

export function getMergeSurveyConflicts(sourceGuestId: number, targetGuestId: number) {
  return rpc<MergeSurveyConflict[]>("get_guest_merge_survey_conflicts", {
    p_source_guest_id: sourceGuestId,
    p_target_guest_id: targetGuestId,
  });
}

export function mergeGuest(sourceGuestId: number, targetGuestId: number, surveyChoices: Record<string, number>): Promise<Guest> {
  return rpc<Guest>("merge_guest", {
    p_source_guest_id: sourceGuestId,
    p_target_guest_id: targetGuestId,
    p_survey_choices: surveyChoices,
  });
}
