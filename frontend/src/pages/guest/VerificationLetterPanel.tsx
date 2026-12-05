import { useId, useState } from "react";
import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";

import {
  formatLetterDate,
  formatStayPeriod,
  getVerificationLetter,
  nightsLabel,
  type VerificationLetter,
} from "../../api/verificationLetterApi";
import "./verification-letter.css";

function todayInEastern(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
}

function LetterBody({ letter }: { letter: VerificationLetter }) {
  const range = letter.from
    ? `between ${formatLetterDate(letter.from)} and ${formatLetterDate(letter.to)}`
    : `through ${formatLetterDate(letter.to)}`;
  const born = letter.dateOfBirth ? ` (date of birth ${formatLetterDate(letter.dateOfBirth)})` : "";

  return (
    <article className="verification-letter">
      <header className="verification-letter__letterhead">
        <p className="verification-letter__facility">{letter.facilityName}</p>
        {letter.facilityAddress && <p>{letter.facilityAddress}</p>}
      </header>
      <p>{formatLetterDate(letter.issuedOn)}</p>
      <p>To whom it may concern:</p>
      {letter.totalNights > 0 ? (
        <>
          <p>
            This letter verifies that <strong>{letter.guestName}</strong>
            {born} stayed overnight at {letter.facilityName} for{" "}
            <strong>{nightsLabel(letter.totalNights)}</strong> {range}. Their first recorded night
            in this period was {formatLetterDate(letter.firstNight!)} and their most recent was{" "}
            {formatLetterDate(letter.lastNight!)}.
          </p>
          <p>Nights stayed:</p>
          <ul className="verification-letter__periods">
            {letter.periods.map((period) => (
              <li key={period.from}>{formatStayPeriod(period)}</li>
            ))}
          </ul>
        </>
      ) : (
        <p>
          Our records show no overnight stays at {letter.facilityName} for{" "}
          <strong>{letter.guestName}</strong>
          {born} {range}.
        </p>
      )}
      <p>These dates come from the shelter's nightly check-in records.</p>
      <div className="verification-letter__signature">
        <p>Sincerely,</p>
        <p className="verification-letter__line">Signature</p>
        <p className="verification-letter__line">Name and title</p>
        <p className="verification-letter__line">Phone or email</p>
      </div>
      <p className="verification-letter__footer">
        Prepared by {letter.issuedBy} on {formatLetterDate(letter.issuedOn)} · Guest ID{" "}
        {letter.guestId}
      </p>
    </article>
  );
}

export default function VerificationLetterPanel({ guestId }: { guestId: number }) {
  const ids = useId();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState(todayInEastern);
  const invalidRange = from !== "" && to !== "" && from > to;
  const letter = useQuery({
    queryKey: ["verification-letter", guestId, from, to],
    queryFn: () => getVerificationLetter(guestId, from, to),
    enabled: !invalidRange,
  });

  return (
    <div className="ui-panel verification-letter-panel">
      <div className="verification-letter-panel__controls">
        <div>
          <h2 className="verification-letter-panel__title">Third Party Verification Letter</h2>
          <p className="verification-letter-panel__hint">
            A printable letter confirming the nights this guest stayed here, for housing programs,
            benefits offices or employers. Leave "From" blank to include every stay.
          </p>
        </div>
        <div className="verification-letter-panel__fields">
          <label htmlFor={`${ids}-from`}>
            From
            <input
              id={`${ids}-from`}
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => setFrom(event.target.value)}
            />
          </label>
          <label htmlFor={`${ids}-to`}>
            To
            <input
              id={`${ids}-to`}
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => setTo(event.target.value)}
            />
          </label>
          <button
            type="button"
            onClick={() => window.print()}
            disabled={!letter.data || invalidRange}
            className="verification-letter-panel__print"
          >
            <Printer size={16} />
            Print letter
          </button>
        </div>
      </div>

      {invalidRange ? (
        <p
          role="alert"
          className="verification-letter-panel__error"
        >
          "From" must be on or before "To".
        </p>
      ) : letter.isPending ? (
        <p className="verification-letter-panel__hint">Preparing letter…</p>
      ) : letter.isError ? (
        <p
          role="alert"
          className="verification-letter-panel__error"
        >
          {axios.isAxiosError(letter.error) && letter.error.response?.status === 403
            ? "You don't have permission to view this guest's stays."
            : "The letter could not be prepared."}
        </p>
      ) : (
        <div className="verification-letter-print-root">
          <LetterBody letter={letter.data} />
        </div>
      )}
    </div>
  );
}
