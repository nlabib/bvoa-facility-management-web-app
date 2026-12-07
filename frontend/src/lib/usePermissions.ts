import { useQuery } from "@tanstack/react-query";

import { getMyPermissions, type PermissionCode } from "../api/permissionsApi";

export const MY_PERMISSIONS_QUERY_KEY = ["my-permissions"] as const;

/**
 * Builds a check for UI elements. Until the list has loaded, nothing is
 * allowed, so buttons appear once confirmed rather than flashing and
 * disappearing. If the list can't be loaded at all (for example the database
 * function isn't deployed yet), everything is shown as before and the
 * database refuses what the user may not do. This only hides controls: every
 * database function still checks the permission itself.
 */
export function permissionChecker(permissions: readonly string[] | undefined, failed = false) {
  const granted = new Set(permissions ?? []);
  return (...codes: PermissionCode[]) => failed || codes.some((code) => granted.has(code));
}

/** `can("GUEST_UPDATE")` is true when the staff member holds that permission here. */
export function usePermissions() {
  const query = useQuery({
    queryKey: MY_PERMISSIONS_QUERY_KEY,
    queryFn: getMyPermissions,
    retry: false,
  });
  return { can: permissionChecker(query.data, query.isError), isLoaded: query.isSuccess };
}
