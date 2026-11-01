import { AxiosError, AxiosHeaders } from "axios";
import { supabase } from "./supabase";

const configuredFacilityId = import.meta.env.VITE_FACILITY_ID ?? "1";

/** The facility this deployment serves. */
export const facilityId = Number(configuredFacilityId);

/**
 * Calls a facility-scoped Supabase database function (see the 20261031000000
 * migration). p_facility_id is added for this deployment's facility.
 * Errors are rethrown as AxiosErrors carrying the HTTP-like status the
 * function reported, so existing `axios.isAxiosError(e) && e.response?.status`
 * handling and `response.data.message` display keep working unchanged.
 */
export async function rpc<T>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  return callFunction<T>(name, { p_facility_id: facilityId, ...params });
}

/** Calls a database function as-is, mapping its errors like rpc(). */
export async function callFunction<T>(name: string, params: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await supabase.rpc(name, params);
  if (error) {
    const status = Number(/status=(\d{3})/.exec(error.details ?? "")?.[1])
      || (error.code === "42501" ? 403 : error.code === "PGRST301" ? 401 : 500);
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
