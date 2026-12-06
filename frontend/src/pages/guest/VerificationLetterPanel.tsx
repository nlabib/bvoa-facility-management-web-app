import { useId, useState, type SubmitEvent } from "react";
import axios from "axios";
import { useQuery } from "@tanstack/react-query";
import { formatLetterDate, formatStayPeriod, getVerificationLetter } from "../../api/verificationLetterApi";
import "./verification-letter.css";

const dataCoverageNote = "The above information represents data from December 12, 2026 to present.";

function numericDate(value: string | null): string {
  if (!value) return "not available";
  const [year, month, day] = value.split("-");
  return `${month}/${day}/${year}`;
}

export default function VerificationLetterPanel({ guestId }: { guestId: number }) {
  const ids = useId();
  const [email, setEmail] = useState("");
  const [agency, setAgency] = useState("");
  const letter = useQuery({
    queryKey: ["verification-letter", guestId],
    queryFn: () => getVerificationLetter(guestId, null, null),
  });

  function emailLetter(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!letter.data) return;
    const data = letter.data;
    const salutation = agency.trim() || "Agency Name";
    const history = data.periods.length
      ? data.periods.map((period) => formatStayPeriod(period)).join("\n")
      : "No recorded stays.";
    const body = [
      `To whom it may concern at ${salutation},`,
      data.totalNights > 0
        ? `${data.guestName} has been a guest of Bigger Vision ${data.totalNights} time(s). Their first instance as a guest was ${numericDate(data.firstNight)} and last instance was ${numericDate(data.lastNight)}. A list of all stays is included below.`
        : `There are no recorded stays at Bigger Vision for ${data.guestName}.`,
      "Bigger Vision's guests are provided evening and morning meals, showers and laundry services, along with personal hygiene and laundry products, and a bed each day they stay with us.",
      `Note: ${dataCoverageNote}`,
      "Sincerely,\nAndrew Wilkin\nExecutive Director\nBigger Vision of Athens\ndirector@bvoa.org\n(706) 621-6611 ext. 9",
      `List of stays\n${history}`,
    ].join("\n\n");
    window.location.href = `mailto:${encodeURIComponent(email.trim())}?subject=${encodeURIComponent("Third Party Verification Letter")}&body=${encodeURIComponent(body)}`;
  }

  return (
    <div className="verification-letter-panel">
      <form
        className="verification-letter-panel__email"
        onSubmit={emailLetter}
      >
        <label htmlFor={`${ids}-email`}>Recipient email</label>
        <input
          id={`${ids}-email`}
          type="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="name@agency.org"
        />
        <button
          type="submit"
          disabled={!letter.data}
        >
          Email Letter
        </button>
        <button type="button" disabled={!letter.data} onClick={() => window.print()}>
          Save as PDF
        </button>
      </form>
      <p className="verification-letter-panel__hint">
        Save the letter as a PDF, then attach it to the email draft to include the logo and formatting.
      </p>
      {letter.isPending ? (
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
          <article className="verification-letter">
            <img
              className="verification-letter__logo"
              src="/verification-letter-logo.jpg"
              alt="Bigger Vision of Athens"
            />
            <div className="verification-letter__salutation">
              <p>
                To whom it may concern at{" "}
                <input
                  aria-label="Agency name"
                  className="verification-letter__agency"
                  placeholder="Agency Name"
                  value={agency}
                  onChange={(event) => setAgency(event.target.value)}
                />
              </p>
              <time dateTime={letter.data.issuedOn}>{formatLetterDate(letter.data.issuedOn)}</time>
            </div>
            {letter.data.totalNights > 0 ? (
              <p>
                {letter.data.guestName} has been a guest of Bigger Vision {letter.data.totalNights}{" "}
                time(s). Their first instance as a guest was {numericDate(letter.data.firstNight)}{" "}
                and last instance was {numericDate(letter.data.lastNight)}. A list of all stays is
                available on the next page.
              </p>
            ) : (
              <p>There are no recorded stays at Bigger Vision for {letter.data.guestName}.</p>
            )}
            <p>
              Bigger Vision's guests are provided evening and morning meals, showers and laundry
              services, along with personal hygiene and laundry products, and a bed each day they
              stay with us.
            </p>
            <p>Note: {dataCoverageNote}</p>
            <div className="verification-letter__signature">
              <p>Sincerely,</p>
              <p>
                Andrew Wilkin
                <br />
                Executive Director
                <br />
                Bigger Vision of Athens
                <br />
                director@bvoa.org
                <br />
                (706) 621-6611 ext. 9
              </p>
            </div>
          </article>
          <section className="verification-letter verification-letter__stays">
            <h2>List of stays</h2>
            {letter.data.periods.length ? (
              <ul>
                {letter.data.periods.map((period) => (
                  <li key={period.from}>{formatStayPeriod(period)}</li>
                ))}
              </ul>
            ) : (
              <p>No recorded stays.</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
