import { useState, type SubmitEvent } from "react";
import type { CreateEmergencyContactInput, EmergencyContact } from "../../features/guests/guestApi";
import { useCreateEmergencyContact } from "../../features/guests/useGuests";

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
  const [contact, setContact] = useState(emptyContact);
  const createContact = useCreateEmergencyContact();

  function update<K extends keyof CreateEmergencyContactInput>(
    field: K,
    value: CreateEmergencyContactInput[K],
  ) {
    setContact((current) => ({ ...current, [field]: value }));
  }

  function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    createContact.mutate(
      {
        guestId,
        contact: {
          ...contact,
          name: contact.name.trim(),
          relationship: contact.relationship?.trim() || null,
          phoneNumber: contact.phoneNumber?.trim() || null,
          email: contact.email?.trim() || null,
        },
      },
      { onSuccess: () => setContact(emptyContact) },
    );
  }

  return (
    <section className="rounded-lg border border-gray-200 bg-white p-6">
      <h2 className="mb-4 text-lg font-semibold text-gray-900">Emergency Contacts</h2>
      {isLoading && <p className="text-gray-500">Loading emergency contacts…</p>}
      {isError && (
        <p
          role="alert"
          className="text-red-600"
        >
          Could not load emergency contacts.
        </p>
      )}
      {!isLoading &&
        !isError &&
        (contacts?.length ? (
          <ul className="space-y-3">
            {contacts.map((savedContact) => (
              <li
                key={savedContact.id}
                className="rounded border p-3"
              >
                <p className="font-medium">
                  {savedContact.name}
                  {savedContact.primary ? " (Primary)" : ""}
                </p>
                <p className="text-sm text-gray-600">
                  {[savedContact.relationship, savedContact.phoneNumber, savedContact.email]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-gray-500">No emergency contacts recorded.</p>
        ))}

      <form
        onSubmit={submit}
        className="mt-6 grid gap-3 border-t pt-5 sm:grid-cols-2"
      >
        <h3 className="sm:col-span-2 font-medium text-gray-900">Add emergency contact</h3>
        <label className="flex flex-col gap-1 text-sm font-medium text-gray-700">
          Name
          <input
            required
            value={contact.name}
            onChange={(event) => update("name", event.target.value)}
            className="rounded border px-3 py-2 font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-gray-700">
          Relationship
          <input
            value={contact.relationship ?? ""}
            onChange={(event) => update("relationship", event.target.value)}
            className="rounded border px-3 py-2 font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-gray-700">
          Phone number
          <input
            type="tel"
            value={contact.phoneNumber ?? ""}
            onChange={(event) => update("phoneNumber", event.target.value)}
            className="rounded border px-3 py-2 font-normal"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-gray-700">
          Email
          <input
            type="email"
            value={contact.email ?? ""}
            onChange={(event) => update("email", event.target.value)}
            className="rounded border px-3 py-2 font-normal"
          />
        </label>
        <label className="flex items-center gap-2 text-sm text-gray-700 sm:col-span-2">
          <input
            type="checkbox"
            checked={contact.primary}
            onChange={(event) => update("primary", event.target.checked)}
          />
          Primary contact
        </label>
        {createContact.isError && (
          <p
            role="alert"
            className="text-sm text-red-600 sm:col-span-2"
          >
            Could not add the emergency contact. Please try again.
          </p>
        )}
        <button
          type="submit"
          disabled={createContact.isPending || !contact.name.trim()}
          className="w-fit rounded bg-blue-600 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-2"
        >
          {createContact.isPending ? "Adding…" : "Add contact"}
        </button>
      </form>
    </section>
  );
}
