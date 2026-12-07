import { useState, type SubmitEvent } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { X } from "lucide-react";
import { deleteEmergencyContact, updateEmergencyContact } from "../../features/guests/guestApi";
import type { CreateEmergencyContactInput, EmergencyContact } from "../../features/guests/guestApi";
import { useCreateEmergencyContact } from "../../features/guests/useGuests";
import "./guest-dialog.css";
import { usePermissions } from "../../lib/usePermissions";

const emptyContact: CreateEmergencyContactInput = {
  name: "",
  relationship: "",
  phoneNumber: "",
  email: "",
  primary: false,
};

type Props = {
  guestId: number;
  contacts?: EmergencyContact[];
  isLoading: boolean;
  isError: boolean;
};

export default function EmergencyContactsPanel({ guestId, contacts, isLoading, isError }: Props) {
  const canUpdateGuest = usePermissions().can("GUEST_UPDATE");
  const [contact, setContact] = useState(emptyContact);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [contactToDelete, setContactToDelete] = useState<EmergencyContact | null>(null);
  const createContact = useCreateEmergencyContact();
  const queryClient = useQueryClient();
  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["guests", guestId, "emergency-contacts"] });
  const updateContact = useMutation({
    mutationFn: ({ id, input }: { id: number; input: CreateEmergencyContactInput }) =>
      updateEmergencyContact(guestId, id, input),
    onSuccess: async () => {
      setEditingId(null);
      setContact(emptyContact);
      await refresh();
    },
  });
  const removeContact = useMutation({
    mutationFn: (id: number) => deleteEmergencyContact(guestId, id),
    onSuccess: async (_result, id) => {
      if (editingId === id) {
        setEditingId(null);
        setContact(emptyContact);
      }
      await refresh();
      setContactToDelete(null);
    },
  });
  const pending = createContact.isPending || updateContact.isPending || removeContact.isPending;

  function update<K extends keyof CreateEmergencyContactInput>(
    field: K,
    value: CreateEmergencyContactInput[K],
  ) {
    setContact((current) => ({ ...current, [field]: value }));
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const input = {
      ...contact,
      name: contact.name.trim(),
      relationship: contact.relationship?.trim() || null,
      phoneNumber: contact.phoneNumber?.trim() || null,
      email: contact.email?.trim() || null,
    };
    if (editingId !== null) updateContact.mutate({ id: editingId, input });
    else
      createContact.mutate(
        { guestId, contact: input },
        { onSuccess: () => setContact(emptyContact) },
      );
  }

  return (
    <>
      <section className="guest-profile-panel emergency-contacts">
        <h2>Emergency Contacts</h2>
        {isLoading && <p className="emergency-contacts__muted">Loading emergency contacts…</p>}
        {isError && (
          <p
            role="alert"
            className="emergency-contacts__error"
          >
            Could not load emergency contacts.
          </p>
        )}
        {!isLoading &&
          !isError &&
          (contacts?.length ? (
            <ul className="emergency-contacts__list">
              {contacts.map((savedContact) => (
                <li key={savedContact.id}>
                  <p className="emergency-contacts__name">
                    {savedContact.name}
                    {savedContact.primary ? " (Primary)" : ""}
                  </p>
                  <p className="emergency-contacts__details">
                    {[savedContact.relationship, savedContact.phoneNumber, savedContact.email]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                  {canUpdateGuest && (
                    <div className="emergency-contacts__actions">
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          createContact.reset();
                          updateContact.reset();
                          removeContact.reset();
                          setEditingId(savedContact.id);
                          setContact({
                            name: savedContact.name,
                            relationship: savedContact.relationship,
                            phoneNumber: savedContact.phoneNumber,
                            email: savedContact.email,
                            primary: savedContact.primary,
                          });
                        }}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => {
                          removeContact.reset();
                          setContactToDelete(savedContact);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="emergency-contacts__muted">No emergency contacts recorded.</p>
          ))}

        {canUpdateGuest && (
          <form
            onSubmit={submit}
            className="emergency-contacts__form"
          >
            <h3>{editingId === null ? "Add emergency contact" : "Edit emergency contact"}</h3>
            <label>
              Name
              <input
                required
                value={contact.name}
                onChange={(event) => update("name", event.target.value)}
              />
            </label>
            <label>
              Relationship
              <input
                value={contact.relationship ?? ""}
                onChange={(event) => update("relationship", event.target.value)}
              />
            </label>
            <label>
              Phone number
              <input
                type="tel"
                value={contact.phoneNumber ?? ""}
                onChange={(event) => update("phoneNumber", event.target.value)}
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={contact.email ?? ""}
                onChange={(event) => update("email", event.target.value)}
              />
            </label>
            <label className="emergency-contacts__primary">
              <input
                type="checkbox"
                checked={contact.primary}
                onChange={(event) => update("primary", event.target.checked)}
              />
              Primary contact
            </label>
            {(createContact.isError || updateContact.isError) && (
              <p
                role="alert"
                className="emergency-contacts__error"
              >
                Could not save the emergency contact change. Please try again.
              </p>
            )}
            <button
              type="submit"
              disabled={pending || !contact.name.trim()}
            >
              {pending ? "Saving…" : editingId === null ? "Add contact" : "Save changes"}
            </button>
            {editingId !== null && (
              <button
                type="button"
                className="emergency-contacts__cancel"
                disabled={pending}
                onClick={() => {
                  setEditingId(null);
                  setContact(emptyContact);
                  updateContact.reset();
                }}
              >
                Cancel edit
              </button>
            )}
          </form>
        )}
      </section>
      {contactToDelete && (
        <div className="guest-dialog-overlay">
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-contact-title"
            aria-describedby="delete-contact-description"
            className="guest-dialog"
          >
            <div className="guest-dialog__header">
              <h2
                id="delete-contact-title"
                className="guest-dialog__title"
              >
                Delete Emergency Contact
              </h2>
              <button
                type="button"
                aria-label="Close"
                className="guest-dialog__close"
                disabled={removeContact.isPending}
                onClick={() => setContactToDelete(null)}
              >
                <X size={20} />
              </button>
            </div>
            <p
              id="delete-contact-description"
              className="guest-dialog__copy"
            >
              Are you sure you want to delete <strong>{contactToDelete.name}</strong>?
            </p>
            {removeContact.isError && (
              <p
                role="alert"
                className="guest-dialog__error"
              >
                Could not delete the emergency contact. Please try again.
              </p>
            )}
            <div className="guest-dialog__actions">
              <button
                type="button"
                className="guest-dialog__button"
                disabled={removeContact.isPending}
                onClick={() => setContactToDelete(null)}
                autoFocus
              >
                Cancel
              </button>
              <button
                type="button"
                className="guest-dialog__button guest-dialog__button--danger"
                disabled={removeContact.isPending}
                onClick={() => removeContact.mutate(contactToDelete.id)}
              >
                {removeContact.isPending ? "Deleting…" : "Delete Contact"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
