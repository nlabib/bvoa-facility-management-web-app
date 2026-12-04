import { callFunction } from "../services/rpc";

export interface AccessibleFacility {
  id: number;
  name: string;
  address: string | null;
}

/** Lists only facilities where the signed-in staff member has a role or granted permission. */
export function listAccessibleFacilities(): Promise<AccessibleFacility[]> {
  return callFunction<AccessibleFacility[]>("list_accessible_facilities");
}

export function canCreateFacility(): Promise<boolean> {
  return callFunction<boolean>("can_create_facility");
}

export function createFacility(name: string, address: string): Promise<AccessibleFacility> {
  return callFunction<AccessibleFacility>("create_facility", {
    p_name: name,
    p_address: address || null,
  });
}
