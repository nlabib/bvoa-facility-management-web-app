import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createGuest, deleteGuest, getEmergencyContacts, getGuest, getGuests, getPotentialDuplicates, mergeGuest, searchGuests, updateGuest } from "../api/guestApi";

export function useGuestSearch(name: string, enabled: boolean = true) {
  return useQuery({
    queryKey: ["guests", "search", name],
    queryFn: () => searchGuests(name),
    enabled,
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
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["guests", "all"],
      });
      queryClient.invalidateQueries({
        queryKey: ["guests", "search"],
      });
      queryClient.invalidateQueries({
        queryKey: ["reservations"],
      });
    },
  });
}

export function useUpdateGuest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, guest }: { id: number; guest: Parameters<typeof updateGuest>[1] }) => updateGuest(id, guest),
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

export function useMergeGuest() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ sourceGuestId, targetGuestId }: { sourceGuestId: number; targetGuestId: number }) =>
      mergeGuest(sourceGuestId, targetGuestId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["guests"] });
    },
  });
}
