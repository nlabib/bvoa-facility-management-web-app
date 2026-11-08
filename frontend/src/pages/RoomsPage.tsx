import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import axios from "axios";
import { MoreVertical, Pencil, Plus, Trash2, X } from "lucide-react";
import { createPortal } from "react-dom";
import { createRoom, deleteRoom, getRooms, updateRoom, type CreateRoomInput, type Room } from "../api/roomApi";
import { getAdminAccess } from "../api/adminAccessApi";

function RoomActionsMenu({
  room,
  onEdit,
  onDelete,
}: {
  room: Room;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const isOpen = position !== null;

  useEffect(() => {
    if (!isOpen) return;

    function dismiss(event: PointerEvent) {
      if (!(event.target instanceof Node)) return;
      if (!triggerRef.current?.contains(event.target) && !menuRef.current?.contains(event.target)) {
        setPosition(null);
      }
    }

    function dismissOnKey(event: KeyboardEvent) {
      if (event.key === "Escape") setPosition(null);
    }

    function dismissOnScroll() {
      setPosition(null);
    }

    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("keydown", dismissOnKey);
    window.addEventListener("scroll", dismissOnScroll, true);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("keydown", dismissOnKey);
      window.removeEventListener("scroll", dismissOnScroll, true);
    };
  }, [isOpen]);

  function openMenu() {
    const bounds = triggerRef.current?.getBoundingClientRect();
    if (!bounds) return;

    setPosition({
      top: bounds.bottom,
      left: bounds.right,
    });
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-label={`Actions for ${room.name}`}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        onClick={() => (isOpen ? setPosition(null) : openMenu())}
        className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-md text-gray-700 hover:bg-gray-100"
      >
        <MoreVertical size={18} />
      </button>
      {isOpen && position && createPortal(
        <div
          ref={menuRef}
          role="menu"
          className="fixed z-[100] min-w-36 rounded-md border bg-white py-1 shadow-lg"
          style={{ top: position.top, left: position.left }}
        >
          <button
            type="button"
            role="menuitem"
            onClick={() => { setPosition(null); onEdit(); }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-100"
          >
            <Pencil size={16} />
            Edit
          </button>
          <button
            type="button"
            role="menuitem"
            onClick={() => { setPosition(null); onDelete(); }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50"
          >
            <Trash2 size={16} />
            Delete
          </button>
        </div>,
        document.body,
      )}
    </>
  );
}

function RoomFormModal({ room, onClose }: { room?: Room; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(room?.name ?? "");
  const [gender, setGender] = useState(room?.gender ?? "");
  const [capacity, setCapacity] = useState(room?.capacity?.toString() ?? "");
  const create = useMutation({
    mutationFn: (input: CreateRoomInput) => room ? updateRoom(room.id, input) : createRoom(input),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["rooms"] }),
        queryClient.invalidateQueries({ queryKey: ["room", room?.id] }),
      ]);
      onClose();
    },
  });

  function handleSubmit(event: React.SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;

    create.mutate({
      name: trimmedName,
      gender: gender || null,
      capacity: capacity === "" ? null : Number(capacity),
    });
  }

  const errorMessage = axios.isAxiosError(create.error)
    ? create.error.response?.data?.message ?? (create.error.response?.status === 403
      ? "You do not have permission to configure this facility."
      : `Could not ${room ? "update" : "create"} the room. Please check the details and try again.`)
    : `Could not ${room ? "update" : "create"} the room. Please check the details and try again.`;
  const action = room ? "Save changes" : "Create Room";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-room-title"
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
      >
        <div className="mb-6 flex items-center justify-between">
          <h2 id="create-room-title" className="text-xl font-semibold">{room ? "Edit Room" : "Create Room"}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer rounded p-1 hover:bg-gray-100"
          >
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="room-name" className="block text-sm font-medium">Room name</label>
            <input
              id="room-name"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={255}
              required
              autoFocus
              className="mt-1 h-10 w-full rounded-md border px-3"
            />
          </div>

          <div>
            <label htmlFor="room-gender" className="block text-sm font-medium">Room gender</label>
            <select
              id="room-gender"
              value={gender}
              onChange={(event) => setGender(event.target.value)}
              className="mt-1 h-10 w-full rounded-md border bg-white px-3"
            >
              <option value="">Unspecified</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Non-Binary">Non-Binary</option>
            </select>
          </div>

          <div>
            <label htmlFor="room-capacity" className="block text-sm font-medium">
              Capacity <span className="font-normal text-gray-500">(optional)</span>
            </label>
            <input
              id="room-capacity"
              type="number"
              min={1}
              step={1}
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
              className="mt-1 h-10 w-full rounded-md border px-3"
            />
          </div>

          {create.isError && <p role="alert" className="text-sm text-red-600">{errorMessage}</p>}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-md border px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={create.isPending}
              className="cursor-pointer rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {create.isPending ? "Saving…" : action}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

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
                        room={room}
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
