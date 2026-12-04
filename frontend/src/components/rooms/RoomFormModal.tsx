import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import axios from "axios";
import { X } from "lucide-react";
import { createRoom, updateRoom } from "../../api/roomApi";
import type { CreateRoomInput, Room } from "../../api/roomApi";
import { genderOptions, otherGenderOption, splitGender, submittedGender } from "../../lib/gender";
import "./room-form.css";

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
    <div className="ui-dialog-backdrop">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="room-form-title"
        className="ui-dialog"
      >
        <div className="ui-dialog-header">
          <h2
            id="room-form-title"
            className="room-form__title"
          >
            {room ? "Edit Room" : "Create Room"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="room-form__close"
          >
            <X size={20} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="room-form"
        >
          <div>
            <label
              htmlFor="room-name"
              className="ui-label"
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
              className="ui-field"
            />
          </div>

          <div>
            <label
              htmlFor="room-gender"
              className="ui-label"
            >
              Room Gender
            </label>
            <select
              id="room-gender"
              value={gender}
              onChange={(event) => setGender(event.target.value)}
              className="ui-field room-form__select"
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
                className="ui-label"
              >
                Another Identity Not Listed
              </label>
              <input
                id="room-custom-gender"
                value={customGender}
                onChange={(event) => setCustomGender(event.target.value)}
                required
                maxLength={50}
                className="ui-field"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="room-capacity"
              className="ui-label"
            >
              Capacity <span className="room-form__optional">(optional)</span>
            </label>
            <input
              id="room-capacity"
              type="number"
              min={1}
              step={1}
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
              className="ui-field"
            />
          </div>

          {save.isError && (
            <p
              role="alert"
              className="room-form__error"
            >
              {errorMessage}
            </p>
          )}

          <div className="room-form__actions">
            <button
              type="button"
              onClick={onClose}
              className="ui-button-secondary"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={save.isPending}
              className="ui-button-primary"
            >
              {save.isPending ? "Saving…" : room ? "Save changes" : "Create Room"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
