import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { X } from "lucide-react";
import { createRoom, updateRoom } from "../../api/roomApi";
import type { CreateRoomInput, Room } from "../../api/roomApi";
import { genderOptions, otherGenderOption, splitGender, submittedGender } from "../../lib/gender";

export function RoomFormModal({ room, onClose }: { room?: Room; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(room?.name ?? "");
  const initialGender = splitGender(room?.gender);
  const [gender, setGender] = useState(initialGender.selection);
  const [customGender, setCustomGender] = useState(initialGender.customGender);
  const [capacity, setCapacity] = useState(room?.capacity?.toString() ?? "");
  const save = useMutation({
    mutationFn: (input: CreateRoomInput) => (room ? updateRoom(room.id, input) : createRoom(input)),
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
    const resolvedGender = submittedGender(gender, customGender);
    if (!trimmedName || (gender === otherGenderOption && !resolvedGender)) return;
    save.mutate({
      name: trimmedName,
      gender: resolvedGender,
      capacity: capacity === "" ? null : Number(capacity),
    });
  }

  const errorMessage = axios.isAxiosError(save.error)
    ? (save.error.response?.data?.message ??
      (save.error.response?.status === 403
        ? "You do not have permission to configure this facility."
        : `Could not ${room ? "update" : "create"} the room. Please check the details and try again.`))
    : `Could not ${room ? "update" : "create"} the room. Please check the details and try again.`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-form-title"
        className="w-full max-w-md rounded-lg bg-white p-6 shadow-xl"
      >
        <div className="mb-6 flex items-center justify-between">
          <h2
            id="room-form-title"
            className="text-xl font-semibold"
          >
            {room ? "Edit Room" : "Create Room"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cursor-pointer rounded p-1 hover:bg-gray-100"
          >
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="room-name"
              className="block text-sm font-medium"
            >
              Room Name
            </label>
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
            <label
              htmlFor="room-gender"
              className="block text-sm font-medium"
            >
              Room Gender
            </label>
            <select
              id="room-gender"
              value={gender}
              onChange={(event) => setGender(event.target.value)}
              className="mt-1 h-10 w-full rounded-md border bg-white px-3"
            >
              <option value="">Unspecified</option>
              {genderOptions.map((option) => (
                <option
                  key={option}
                  value={option}
                >
                  {option}
                </option>
              ))}
              <option value={otherGenderOption}>Another Identity Not Listed</option>
            </select>
          </div>

          {gender === otherGenderOption && (
            <div>
              <label
                htmlFor="room-custom-gender"
                className="block text-sm font-medium"
              >
                Another Identity Not Listed
              </label>
              <input
                id="room-custom-gender"
                value={customGender}
                onChange={(event) => setCustomGender(event.target.value)}
                required
                maxLength={50}
                className="mt-1 h-10 w-full rounded-md border px-3"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="room-capacity"
              className="block text-sm font-medium"
            >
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

          {save.isError && (
            <p
              role="alert"
              className="text-sm text-red-600"
            >
              {errorMessage}
            </p>
          )}

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border px-4 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={save.isPending}
              className="rounded-md bg-blue-600 px-4 py-2 text-sm text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {save.isPending ? "Saving…" : room ? "Save changes" : "Create Room"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
