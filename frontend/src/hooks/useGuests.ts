import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { createGuest, deleteGuest, getGuest, getGuests, searchGuests } from "../api/guestApi";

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
        queryKey: ["guests"],
      });
    },
  });
}