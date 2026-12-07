import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createEmergencyContact,
  createGuest,
  deleteGuest,
  getEmergencyContacts,
  getGuest,
  getGuestPage,
  getGuests,
  getPotentialDuplicates,
  mergeGuest,
  searchGuests,
  updateGuest,
} from "./guestApi";

export function useGuestSearch(name: string, enabled: boolean = true) {
  return useQuery({
    queryKey: ["guests", "search", name],
    queryFn: () => searchGuests(name),
    enabled,
  });
}

export function useGuestPage(name: string | null, page: number, size: number, suspendedOnly = false) {
  return useQuery({
    queryKey: ["guests", "page", name, page, size, suspendedOnly],
    queryFn: () => getGuestPage(name, page, size, suspendedOnly),
  });
}

export function useGuest(id: number) {
  return useQuery({
    queryKey: ["guests", id],
    queryFn: () => getGuest(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useGuests(enabled: boolean = true) {
  return useQuery({
    queryKey: ["guests", "all"],
    queryFn: getGuests,
    enabled,
  });
}

export function useCreateGuest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createGuest,

    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["guests"],
      });
    },
  });
}

export function useDeleteGuest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteGuest,
    onSuccess: async (_, guestId) => {
      // The guest-search page uses paginated keys ("guests", "page", ...),
      // so invalidating only the legacy all/search keys leaves its visible
      // results stale until the browser is refreshed.
      queryClient.removeQueries({ queryKey: ["guests", guestId] });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["guests"] }),
        queryClient.invalidateQueries({ queryKey: ["reservations"] }),
      ]);
    },
  });
}

export function useUpdateGuest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, guest }: { id: number; guest: Parameters<typeof updateGuest>[1] }) =>
      updateGuest(id, guest),
    onSuccess: (guest) => {
      queryClient.setQueryData(["guests", guest.id], guest);
      queryClient.invalidateQueries({ queryKey: ["guests"] });
    },
  });
}

export function usePotentialDuplicates(id: number) {
  return useQuery({
    queryKey: ["guests", id, "potential-duplicates"],
    queryFn: () => getPotentialDuplicates(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useEmergencyContacts(id: number) {
  return useQuery({
    queryKey: ["guests", id, "emergency-contacts"],
    queryFn: () => getEmergencyContacts(id),
    enabled: Number.isInteger(id) && id > 0,
  });
}

export function useCreateEmergencyContact() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      guestId,
      contact,
    }: {
      guestId: number;
      contact: Parameters<typeof createEmergencyContact>[1];
    }) => createEmergencyContact(guestId, contact),
    onSuccess: (_contact, { guestId }) =>
      queryClient.invalidateQueries({ queryKey: ["guests", guestId, "emergency-contacts"] }),
  });
}

export function useMergeGuest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      sourceGuestId,
      targetGuestId,
      surveyChoices,
    }: {
      sourceGuestId: number;
      targetGuestId: number;
      surveyChoices: Record<string, number>;
    }) => mergeGuest(sourceGuestId, targetGuestId, surveyChoices),
    onSuccess: (guest) => {
      // The source profile is retired by the merge. Mark guest queries stale
      // without refetching the still-mounted source while navigation completes.
      queryClient.invalidateQueries({ queryKey: ["guests"], refetchType: "none" });
      queryClient.setQueryData(["guests", guest.id], guest);
      queryClient.invalidateQueries({ queryKey: ["reservations"] });
    },
  });
}
