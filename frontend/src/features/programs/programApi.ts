import { rpc } from "../../services/rpc";

export type ShelterProgram = {
  id: number;
  code: string;
  displayName: string;
  description: string;
  programType: "INTERNAL" | "EXTERNAL";
  allocatedBins: number;
  enrolledParticipants: number;
  binsOccupied: number;
  noShowExempt: boolean;
  reservedCapacity: number;
  enabled: boolean;
  /** Local facility time; null means the program has no check-in deadline. */
  checkInDeadline: string | null;
};

export type ProgramParticipation = {
  id: number;
  programId: number;
  guestId: number;
  guestName?: string;
  programName?: string;
  programType?: "INTERNAL" | "EXTERNAL";
  startedOn: string;
  endedOn: string | null;
  active?: boolean;
};

export type ProgramOption = {
  id: number;
  displayName: string;
  allocatedBins: number;
  enrolledParticipants: number;
};

export const listShelterPrograms = () => rpc<ShelterProgram[]>("list_shelter_programs");

export const saveShelterProgram = (
  input: Pick<
    ShelterProgram,
    "code" | "displayName" | "noShowExempt" | "reservedCapacity" | "enabled"
  >,
) =>
  rpc<ShelterProgram>("save_shelter_program", {
    p_code: input.code,
    p_display_name: input.displayName,
    p_no_show_exempt: input.noShowExempt,
    p_reserved_capacity: input.reservedCapacity,
    p_enabled: input.enabled,
  });

export const updatePartnerProgram = (
  programId: number,
  input: Pick<
    ShelterProgram,
    "displayName" | "description" | "programType" | "allocatedBins" | "enabled" | "checkInDeadline"
  >,
) =>
  rpc<
    Pick<
      ShelterProgram,
      | "id"
      | "code"
      | "displayName"
      | "description"
      | "programType"
      | "allocatedBins"
      | "enabled"
      | "checkInDeadline"
    >
  >("update_partner_program", {
    p_program_id: programId,
    p_display_name: input.displayName,
    p_description: input.description,
    p_program_type: input.programType,
    p_allocated_bins: input.allocatedBins,
    p_enabled: input.enabled,
    p_check_in_deadline: input.checkInDeadline,
  });

export const savePartnerProgramWithBins = (
  programId: number,
  input: Pick<
    ShelterProgram,
    "displayName" | "description" | "programType" | "allocatedBins" | "enabled" | "checkInDeadline"
  >,
  binIds: number[],
) =>
  rpc<void>("save_partner_program_with_bins", {
    p_program_id: programId,
    p_display_name: input.displayName,
    p_description: input.description,
    p_program_type: input.programType,
    p_allocated_bins: input.allocatedBins,
    p_enabled: input.enabled,
    p_check_in_deadline: input.checkInDeadline,
    p_bin_ids: binIds,
  });

export const createPartnerProgram = (
  input: Pick<
    ShelterProgram,
    "code" | "displayName" | "description" | "programType" | "allocatedBins" | "checkInDeadline"
  >,
) =>
  rpc<
    Pick<
      ShelterProgram,
      | "id"
      | "code"
      | "displayName"
      | "description"
      | "programType"
      | "allocatedBins"
      | "enabled"
      | "checkInDeadline"
    >
  >("create_partner_program", {
    p_code: input.code,
    p_display_name: input.displayName,
    p_description: input.description,
    p_program_type: input.programType,
    p_allocated_bins: input.allocatedBins,
    p_check_in_deadline: input.checkInDeadline,
  });

export const deletePartnerProgram = (programId: number) =>
  rpc<void>("delete_partner_program", { p_program_id: programId });

export const recordProgramParticipation = (programId: number, guestId: number, startedOn: string) =>
  rpc<ProgramParticipation>("record_program_participation", {
    p_program_id: programId,
    p_guest_id: guestId,
    p_started_on: startedOn,
  });

export const endProgramParticipation = (participationId: number, endedOn: string) =>
  rpc<ProgramParticipation>("end_program_participation", {
    p_participation_id: participationId,
    p_ended_on: endedOn,
  });

export const listProgramParticipations = (programId: number, asOf: string) =>
  rpc<ProgramParticipation[]>("list_program_participations", {
    p_program_id: programId,
    p_as_of: asOf,
  });

export const listGuestProgramParticipations = (guestId: number) =>
  rpc<ProgramParticipation[]>("list_guest_program_participations", { p_guest_id: guestId });

export const listGuestProgramOptions = () => rpc<ProgramOption[]>("list_guest_program_options");
