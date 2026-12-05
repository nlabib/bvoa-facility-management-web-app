import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import axios from "axios";
import { Plus } from "lucide-react";
import { deleteRoom, getRooms, type Room } from "../api/roomApi";
import { RoomActionsMenu } from "../components/rooms/RoomActionsMenu";
import { RoomFormModal } from "../components/rooms/RoomFormModal";
import { getAdminAccess } from "../api/adminAccessApi";
import "./rooms.css";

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
  const errorMessage =
    errorStatus === 401
      ? "Please sign in again to view rooms."
      : errorStatus === 403
        ? "You do not have permission to view rooms at this facility."
        : "Could not load rooms.";

  return (
    <main className="rooms-page">
      <header className="rooms-page__header">
        <div>
          <h1 className="rooms-page__title">Rooms</h1>
          <p className="rooms-page__intro">View rooms configured for this facility.</p>
        </div>
        {access.data?.canConfigureFacility && (
          <button
            type="button"
            onClick={() => setIsCreateOpen(true)}
            className="rooms-page__primary-action"
          >
            <Plus size={18} />
            Create Room
          </button>
        )}
      </header>

      {rooms.isPending && <p className="rooms-page__status">Loading rooms…</p>}
      {rooms.isError && (
        <p
          role="alert"
          className="rooms-page__error"
        >
          {errorMessage}
        </p>
      )}
      {rooms.isSuccess && rooms.data.length === 0 && (
        <p className="rooms-page__empty">No rooms are configured for this facility.</p>
      )}
      {rooms.isSuccess && rooms.data.length > 0 && (
        <div className="rooms-table-wrap">
          <table className="rooms-table">
            <thead>
              <tr>
                <th
                  scope="col"
                  className="rooms-table__id"
                >
                  ID
                </th>
                <th scope="col">Room</th>
                <th scope="col">Gender</th>
                <th scope="col">Capacity</th>
                {access.data?.canConfigureFacility && <th scope="col">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {rooms.data.map((room) => (
                <tr key={room.id}>
                  <td className="rooms-table__id">{room.id}</td>
                  <td className="rooms-table__name">
                    <Link
                      to="/rooms/$roomId"
                      params={{ roomId: String(room.id) }}
                      className="rooms-table__link"
                    >
                      {room.name}
                    </Link>
                  </td>
                  <td className="rooms-table__text">{room.gender ?? "Unspecified"}</td>
                  <td className="rooms-table__text">
                    {room.occupancyCount ?? 0}/{room.capacity ?? "—"}
                  </td>
                  {access.data?.canConfigureFacility && (
                    <td>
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
      {roomToEdit && (
        <RoomFormModal
          key={roomToEdit.id}
          room={roomToEdit}
          onClose={() => setRoomToEdit(null)}
        />
      )}
      {roomToDelete && (
        <div className="room-dialog-overlay">
          <section
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-room-title"
            className="room-dialog"
          >
            <h2
              id="delete-room-title"
              className="room-dialog__title"
            >
              Delete {roomToDelete.name}?
            </h2>
            <p className="room-dialog__copy">
              This permanently deletes the room. Rooms with linked beds or guest stays cannot be
              deleted.
            </p>
            {removeRoom.isError && (
              <p
                role="alert"
                className="room-dialog__copy room-modal__error"
              >
                {axios.isAxiosError<{ message?: string }>(removeRoom.error)
                  ? (removeRoom.error.response?.data?.message ?? "Could not delete the room.")
                  : "Could not delete the room."}
              </p>
            )}
            <div className="room-dialog__actions">
              <button
                type="button"
                disabled={removeRoom.isPending}
                onClick={() => setRoomToDelete(null)}
                className="room-dialog__button"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={removeRoom.isPending}
                onClick={() => removeRoom.mutate(roomToDelete.id)}
                className="room-dialog__button room-dialog__button--danger"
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
