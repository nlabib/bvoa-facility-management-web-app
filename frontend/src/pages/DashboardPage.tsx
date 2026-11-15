import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { getFacilityReportingSummary } from "../api/reportingApi";

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function number(value: number) {
  return new Intl.NumberFormat().format(value);
}

function DashboardPage() {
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

  const loadReport = (event: React.FormEvent) => {
    event.preventDefault();
    if (startDate <= endDate) setActiveRange({ start: startDate, end: endDate });
  };

  const cards = report.data ? [
    ["Reservations", report.data.reservationCount],
    ["Checked in", report.data.checkedInCount],
    ["Unique guests", report.data.uniqueGuestCount],
    ["Actual stays", report.data.stayCount],
    ["No-shows", report.data.noShowCount],
    ["Activities", report.data.activityCount],
  ] : [];

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Facility reporting</h1>
        <p className="mt-1 text-sm text-slate-600">Operational totals are scoped to your facility and reconcile to reservation and activity records.</p>
      </div>

      <form onSubmit={loadReport} className="flex flex-wrap items-end gap-3 rounded-lg border bg-white p-4 shadow-sm">
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">Start date
          <input className="rounded border px-3 py-2" type="date" value={startDate} max={endDate} onChange={(event) => setStartDate(event.target.value)} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">End date
          <input className="rounded border px-3 py-2" type="date" value={endDate} min={startDate} onChange={(event) => setEndDate(event.target.value)} />
        </label>
        <button className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50" disabled={startDate > endDate || report.isFetching} type="submit">
          {report.isFetching ? "Loading…" : "Run report"}
        </button>
      </form>

      {report.isError && <p role="alert" className="rounded border border-red-200 bg-red-50 p-4 text-red-700">Unable to load the report. Confirm that your role has the REPORT_VIEW permission.</p>}
      {report.isLoading && <p className="text-slate-600">Loading report…</p>}

      {report.data && <>
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {cards.map(([label, value]) => <article key={String(label)} className="rounded-lg border bg-white p-4 shadow-sm">
            <p className="text-sm text-slate-600">{label}</p><p className="mt-1 text-2xl font-semibold text-slate-900">{number(Number(value))}</p>
          </article>)}
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <article className="rounded-lg border bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-slate-900">Reservation outcomes</h2>
            <dl className="mt-3 divide-y text-sm">
              {Object.entries(report.data.reservationCountsByStatus).map(([status, count]) => <div key={status} className="flex justify-between py-2"><dt>{status.replaceAll("_", " ")}</dt><dd className="font-medium">{number(count)}</dd></div>)}
            </dl>
          </article>
          <article className="rounded-lg border bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-slate-900">Service participation</h2>
            <dl className="mt-3 divide-y text-sm">
              {Object.entries(report.data.activityCountsByType).map(([type, count]) => <div key={type} className="flex justify-between py-2"><dt>{type}</dt><dd className="font-medium">{number(count)}</dd></div>)}
              {!Object.keys(report.data.activityCountsByType).length && <p className="py-2 text-slate-600">No activity attendance was recorded in this range.</p>}
            </dl>
          </article>
        </section>
      </>}
    </main>
  );
}

export default DashboardPage;
