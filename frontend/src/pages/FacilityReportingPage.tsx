import { useQuery } from "@tanstack/react-query";
import { useMemo, useState, type SubmitEvent } from "react";
import { getFacilityReportingSummary } from "../api/reportingApi";
import "./facility-pages.css";

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function number(value: number) {
  return new Intl.NumberFormat().format(value);
}

function FacilityReportingPage() {
  const initialRange = useMemo(() => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    return { start: isoDate(start), end: isoDate(end) };
  }, []);
  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);
  const [activeRange, setActiveRange] = useState(initialRange);
  const report = useQuery({
    queryKey: ["facility-report", activeRange],
    queryFn: () => getFacilityReportingSummary(activeRange.start, activeRange.end),
  });

  const loadReport = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (startDate <= endDate) setActiveRange({ start: startDate, end: endDate });
  };

  const cards = report.data
    ? [
        ["Reservations", report.data.reservationCount],
        ["Checked in", report.data.checkedInCount],
        ["Unique guests", report.data.uniqueGuestCount],
        ["Actual stays", report.data.stayCount],
        ["No-shows", report.data.noShowCount],
        ["Activities", report.data.activityCount],
      ]
    : [];

  return (
    <main className="facility-page facility-report">
      <div>
        <h1 className="facility-page__title">Facility reporting</h1>
        <p className="facility-page__intro">
          Operational totals are scoped to your facility and reconcile to reservation and activity
          records.
        </p>
      </div>

      <form
        onSubmit={loadReport}
        className="facility-report__form"
      >
        <label className="facility-report__label">
          Start date
          <input
            className="facility-report__input"
            type="date"
            value={startDate}
            max={endDate}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </label>
        <label className="facility-report__label">
          End date
          <input
            className="facility-report__input"
            type="date"
            value={endDate}
            min={startDate}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </label>
        <button
          className="facility-report__submit"
          disabled={startDate > endDate || report.isFetching}
          type="submit"
        >
          {report.isFetching ? "Loading…" : "Run report"}
        </button>
      </form>

      {report.isError && (
        <p
          role="alert"
          className="facility-report__error"
        >
          Unable to load the report. Confirm that your role has the REPORT_VIEW permission.
        </p>
      )}
      {report.isLoading && <p className="facility-report__loading">Loading report…</p>}

      {report.data && (
        <>
          <section className="facility-report__cards">
            {cards.map(([label, value]) => (
              <article
                key={String(label)}
                className="facility-report__card"
              >
                <p className="facility-report__metric-label">{label}</p>
                <p className="facility-report__metric-value">{number(Number(value))}</p>
              </article>
            ))}
          </section>

          <section className="facility-report__details">
            <article className="facility-report__panel">
              <h2 className="facility-report__panel-title">Reservation outcomes</h2>
              <dl className="facility-report__list">
                {Object.entries(report.data.reservationCountsByStatus).map(([status, count]) => (
                  <div
                    key={status}
                    className="facility-report__row"
                  >
                    <dt>{status.replaceAll("_", " ")}</dt>
                    <dd className="facility-report__count">{number(count)}</dd>
                  </div>
                ))}
              </dl>
            </article>
            <article className="facility-report__panel">
              <h2 className="facility-report__panel-title">Service participation</h2>
              <dl className="facility-report__list">
                {Object.entries(report.data.activityCountsByType).map(([type, count]) => (
                  <div
                    key={type}
                    className="facility-report__row"
                  >
                    <dt>{type}</dt>
                    <dd className="facility-report__count">{number(count)}</dd>
                  </div>
                ))}
                {!Object.keys(report.data.activityCountsByType).length && (
                  <p className="facility-report__empty">
                    No activity attendance was recorded in this range.
                  </p>
                )}
              </dl>
            </article>
          </section>
        </>
      )}
    </main>
  );
}

export default FacilityReportingPage;
