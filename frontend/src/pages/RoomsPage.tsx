import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import axios from "axios";
import { Plus } from "lucide-react";
import { deleteRoom, getRooms, type Room } from "../api/roomApi";
import { RoomActionsMenu } from "../components/rooms/RoomActionsMenu";
import { RoomFormModal } from "../components/rooms/RoomFormModal";
import { getAdminAccess } from "../api/adminAccessApi";

export default function RoomsPage() {
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [roomToEdit, setRoomToEdit] = useState<Room | null>(null);
  const [roomToDelete, setRoomToDelete] = useState<Room | null>(null);
  const queryClient = useQueryClient();
  const rooms = useQuery({ queryKey: ["rooms"], queryFn: getRooms });
  const access = useQuery({
    queryKey: ["facility-admin-access"],
    queryFn: getAdminAccess,
    retry: false,
  });
  const removeRoom = useMutation({
    mutationFn: (roomId: number) => deleteRoom(roomId),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["rooms"] }),
        queryClient.invalidateQueries({ queryKey: ["room"] }),
      ]);
      setRoomToDelete(null);
    },
  });

  const errorStatus = axios.isAxiosError(rooms.error) ? rooms.error.response?.status : undefined;
  const errorMessage = errorStatus === 401
    ? "Please sign in again to view rooms."
    : errorStatus === 403
      ? "You do not have permission to view rooms at this facility."
      : "Could not load rooms.";

  return (
    <main className="w-full space-y-6 p-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-gray-900">Rooms</h1>
          <p className="mt-1 text-sm text-gray-600">View rooms configured for this facility.</p>
        </div>
        {access.data?.canConfigureFacility && (
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md bg-blue-600 px-4 text-sm text-white hover:bg-blue-700"
          >
            <Plus size={18} />
            Create Room
          </button>
        )}
      </header>

      {rooms.isPending && <p className="text-gray-500">Loading rooms…</p>}
      {rooms.isError && <p role="alert" className="text-red-600">{errorMessage}</p>}
      {rooms.isSuccess && rooms.data.length === 0 && (
        <p className="rounded-lg border border-gray-200 bg-white p-4 text-gray-600">
          No rooms are configured for this facility.
        </p>
      )}
      {rooms.isSuccess && rooms.data.length > 0 && (
        <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-gray-100 text-gray-700">
              <tr>
                <th scope="col" className="w-24 px-4 py-3 font-medium">ID</th>
                <th scope="col" className="px-4 py-3 font-medium">Room</th>
                <th scope="col" className="px-4 py-3 font-medium">Gender</th>
                <th scope="col" className="px-4 py-3 font-medium">Capacity</th>
                {access.data?.canConfigureFacility && <th scope="col" className="px-4 py-3 font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {rooms.data.map((room) => (
                <tr key={room.id} className="border-t border-gray-200 hover:bg-gray-50">
                  <td className="px-4 py-3 text-gray-600">{room.id}</td>
                  <td className="px-4 py-3 font-medium text-gray-900">
                    <Link
                      to="/rooms/$roomId"
                      params={{ roomId: String(room.id) }}
                      className="text-blue-700 hover:underline"
                    >
                      {room.name}
                    </Link>
                  </td>
                  <td className="px-4 py-3 text-gray-700">{room.gender ?? "Unspecified"}</td>
                  <td className="px-4 py-3 text-gray-700">
                    {room.occupancyCount ?? 0}/{room.capacity ?? "—"}
                  </td>
                  {access.data?.canConfigureFacility && (
                    <td className="px-4 py-3">
                      <RoomActionsMenu
                        item={room}
                        onEdit={() => setRoomToEdit(room)}
                        onDelete={() => {
                          removeRoom.reset();
                          setRoomToDelete(room);
                        }}
                      />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {isCreateOpen && <RoomFormModal onClose={() => setIsCreateOpen(false)} />}
      {roomToEdit && <RoomFormModal key={roomToEdit.id} room={roomToEdit} onClose={() => setRoomToEdit(null)} />}
      {roomToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-room-title"
            className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
          >
            <h2 id="delete-room-title" className="text-xl font-semibold">Delete {roomToDelete.name}?</h2>
            <p className="mt-3 text-sm text-gray-600">
              This permanently deletes the room. Rooms with linked beds or guest stays cannot be deleted.
            </p>
            {removeRoom.isError && (
              <p role="alert" className="mt-3 text-sm text-red-600">
                {axios.isAxiosError<{ message?: string }>(removeRoom.error)
                  ? removeRoom.error.response?.data?.message ?? "Could not delete the room."
                  : "Could not delete the room."}
              </p>
            )}
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                disabled={removeRoom.isPending}
                onClick={() => setRoomToDelete(null)}
                className="rounded-md border px-4 py-2 text-sm disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removeRoom.isPending}
                onClick={() => removeRoom.mutate(roomToDelete.id)}
                className="rounded-md bg-red-600 px-4 py-2 text-sm text-white hover:bg-red-700 disabled:opacity-50"
              >
                {removeRoom.isPending ? "Deleting…" : "Delete room"}
              </button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
