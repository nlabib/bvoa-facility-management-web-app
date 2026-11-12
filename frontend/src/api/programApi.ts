import { rpc } from "../services/rpc";

export type ShelterProgram = {
  id: number;
  code: string;
  displayName: string;
  noShowExempt: boolean;
  reservedCapacity: number;
  enabled: boolean;
};

export type ProgramParticipation = {
  id: number;
  programId: number;
  guestId: number;
  guestName?: string;
  startedOn: string;
  endedOn: string | null;
};

export const listShelterPrograms = () => rpc<ShelterProgram[]>("list_shelter_programs");

export const saveShelterProgram = (input: Omit<ShelterProgram, "id">) => rpc<ShelterProgram>("save_shelter_program", {
  p_code: input.code,
  p_display_name: input.displayName,
  p_no_show_exempt: input.noShowExempt,
  p_reserved_capacity: input.reservedCapacity,
  p_enabled: input.enabled,
});

export const recordProgramParticipation = (programId: number, guestId: number, startedOn: string) =>
  rpc<ProgramParticipation>("record_program_participation", { p_program_id: programId, p_guest_id: guestId, p_started_on: startedOn });

export const endProgramParticipation = (participationId: number, endedOn: string) =>
  rpc<ProgramParticipation>("end_program_participation", { p_participation_id: participationId, p_ended_on: endedOn });

export const listProgramParticipations = (programId: number, asOf: string) =>
  rpc<ProgramParticipation[]>("list_program_participations", { p_program_id: programId, p_as_of: asOf });
