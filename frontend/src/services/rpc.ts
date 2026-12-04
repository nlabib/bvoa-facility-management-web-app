import { AxiosError, AxiosHeaders } from "axios";
import { supabase } from "./supabase";

const selectedFacilityStorageKey = "bvoa-selected-facility-id";

function readSelectedFacilityId(): number | null {
  const value = sessionStorage.getItem(selectedFacilityStorageKey);
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

/** The facility selected for this browser session. */
export let facilityId = readSelectedFacilityId();

export function selectFacility(id: number): void {
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error("A valid facility is required");
  facilityId = id;
  sessionStorage.setItem(selectedFacilityStorageKey, String(id));
}

export function clearSelectedFacility(): void {
  facilityId = null;
  sessionStorage.removeItem(selectedFacilityStorageKey);
}

/**
 * Calls a facility-scoped Supabase database function (see the 20261031000000
 * migration). p_facility_id is added for this deployment's facility.
 * Errors are rethrown as AxiosErrors carrying the HTTP-like status the
 * function reported, so existing `axios.isAxiosError(e) && e.response?.status`
 * handling and `response.data.message` display keep working unchanged.
 */
export async function rpc<T>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  if (facilityId === null) throw new Error("Select a facility before accessing facility data");
  return callFunction<T>(name, { p_facility_id: facilityId, ...params });
}

/** Calls a database function as-is, mapping its errors like rpc(). */
export async function callFunction<T>(
  name: string,
  params: Record<string, unknown> = {},
): Promise<T> {
  const { data, error } = await supabase.rpc(name, params);
  if (error) {
    const status =
      Number(/status=(\d{3})/.exec(error.details ?? "")?.[1]) ||
      (error.code === "42501" ? 403 : error.code === "PGRST301" ? 401 : 500);
    const headers = new AxiosHeaders();
    throw new AxiosError(error.message, String(status), undefined, undefined, {
      status,
      statusText: error.message,
      data: { message: error.message },
      headers,
      config: { headers },
    });
  }
  return data as T;
}
