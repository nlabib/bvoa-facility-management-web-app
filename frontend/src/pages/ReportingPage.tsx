import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { useMemo, useState, type SubmitEvent } from "react";
import { getFacilityReportingSummary } from "../api/reportingApi";
import type { FacilityReportingSummary, Statistics } from "../api/reportingApi";

function isoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}
function number(value: number | null | undefined) {
  return value == null
    ? "—"
    : new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value);
}
function Statistic({ label, value }: { label: string; value: Statistics }) {
  return (
    <div>
      <dt className="text-slate-600">{label}</dt>
      <dd className="font-medium">
        mean {number(value.mean)} · median {number(value.median)} · mode {number(value.mode)}
      </dd>
    </div>
  );
}

function Comparison({
  current,
  previous,
}: {
  current: FacilityReportingSummary;
  previous?: FacilityReportingSummary;
}) {
  if (!previous) return null;
  const rows: [string, number, number][] = [
    ["Unique guests", current.uniqueGuestCount, previous.uniqueGuestCount],
    ["Stays", current.stayCount, previous.stayCount],
    ["New guests", current.newGuestCount, previous.newGuestCount],
    ["Accepted call-ins", current.acceptedCallInCount, previous.acceptedCallInCount],
  ];
  return (
    <section className="rounded-lg border bg-white p-4 shadow-sm">
      <h2 className="font-semibold text-slate-900">Period Comparison</h2>
      <p className="mt-1 text-sm text-slate-600">
        Current period compared with the optional second period.
      </p>
      <dl className="mt-3 divide-y text-sm">
        {rows.map(([label, now, then]) => (
          <div
            key={label}
            className="flex justify-between gap-3 py-2"
          >
            <dt>{label}</dt>
            <dd>
              {number(now)} vs {number(then)}{" "}
              <span
                className={
                  now === then ? "text-slate-500" : now > then ? "text-emerald-700" : "text-red-700"
                }
              >
                ({now - then >= 0 ? "+" : ""}
                {number(now - then)})
              </span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function displayDate(value: string) {
  return new Date(`${value}T00:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function ReportingPage() {
  const initialRange = useMemo(() => {
    const end = new Date();
    const start = new Date(end);
    start.setDate(start.getDate() - 6);
    return { start: isoDate(start), end: isoDate(end) };
  }, []);
  const [startDate, setStartDate] = useState(initialRange.start);
  const [endDate, setEndDate] = useState(initialRange.end);
  const [compareStart, setCompareStart] = useState("");
  const [compareEnd, setCompareEnd] = useState("");
  const [activeRange, setActiveRange] = useState<{ start: string; end: string } | null>(null);
  const [activeCompare, setActiveCompare] = useState<{ start: string; end: string } | null>(null);
  const report = useQuery({
    queryKey: ["facility-report", activeRange],
    queryFn: () => getFacilityReportingSummary(activeRange!.start, activeRange!.end),
    enabled: activeRange !== null,
  });
  const comparison = useQuery({
    queryKey: ["facility-report", activeCompare],
    queryFn: () => getFacilityReportingSummary(activeCompare!.start, activeCompare!.end),
    enabled: activeCompare !== null,
  });
  const loadReport = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (startDate <= endDate && (!compareStart || compareStart <= compareEnd)) {
      setActiveRange({ start: startDate, end: endDate });
      setActiveCompare(
        compareStart && compareEnd ? { start: compareStart, end: compareEnd } : null,
      );
    }
  };
  const data = report.data;
  const cards = [
    ["Days in range", data?.daysInRange],
    ["Unique guests", data?.uniqueGuestCount],
    ["Stays", data?.stayCount],
    ["New guests", data?.newGuestCount],
    ["Accepted call-ins", data?.acceptedCallInCount],
    ["Activities", data?.activityCount],
  ];
  const stayDistributionTotal = data?.stayDistribution.reduce(
    (total, row) => total + row.guestCount,
    0,
  );
  return (
    <main className="report-print-root mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Facility Reporting</h1>
          <p className="mt-1 text-sm text-slate-600">
            Selected-period service, guest, demographic, and return-history measures.
          </p>
          {data && activeRange && (
            <p className="mt-1 hidden text-sm text-slate-700 print:block">
              Report period: {displayDate(activeRange.start)} – {displayDate(activeRange.end)}
              {activeCompare && comparison.data
                ? `, compared with ${displayDate(activeCompare.start)} – ${displayDate(activeCompare.end)}`
                : ""}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => window.print()}
          disabled={!data || report.isFetching || comparison.isFetching}
          title={data ? "Print this report" : "Run a report first, then print it"}
          className="inline-flex items-center gap-2 rounded border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 print:hidden"
        >
          <Printer
            aria-hidden="true"
            className="h-4 w-4"
          />
          Print Report
        </button>
      </div>
      <form
        onSubmit={loadReport}
        className="flex flex-wrap items-end gap-3 rounded-lg border bg-white p-4 shadow-sm print:hidden"
      >
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Start Date
          <input
            className="rounded border px-3 py-2"
            type="date"
            value={startDate}
            max={endDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          End Date
          <input
            className="rounded border px-3 py-2"
            type="date"
            value={endDate}
            min={startDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Compare From (Optional)
          <input
            className="rounded border px-3 py-2"
            type="date"
            value={compareStart}
            max={compareEnd || undefined}
            onChange={(e) => setCompareStart(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
          Compare To (Optional)
          <input
            className="rounded border px-3 py-2"
            type="date"
            value={compareEnd}
            min={compareStart || undefined}
            onChange={(e) => setCompareEnd(e.target.value)}
          />
        </label>
        <button
          className="rounded bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
          disabled={
            startDate > endDate ||
            (!!compareStart && (!compareEnd || compareStart > compareEnd)) ||
            report.isFetching
          }
          type="submit"
        >
          {report.isFetching ? "Loading…" : "Run Report"}
        </button>
      </form>
      {(report.isError || comparison.isError) && (
        <p
          role="alert"
          className="print:hidden rounded border border-red-200 bg-red-50 p-4 text-red-700"
        >
          Unable to load the report. Confirm that your role has the REPORT_VIEW permission.
        </p>
      )}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map(([label, value]) => (
          <article
            key={String(label)}
            className="rounded-lg border bg-white p-4 shadow-sm"
          >
            <p className="text-sm text-slate-600">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-slate-900">
              {number(typeof value === "number" ? value : null)}
            </p>
          </article>
        ))}
      </section>
      {!data && !report.isFetching && (
        <p className="print:hidden text-sm text-slate-600">
          Choose a date range and select Run report to load reporting data.
        </p>
      )}
      {data && (
        <>
          <Comparison
            current={data}
            previous={comparison.data}
          />
          <section className="grid gap-6 lg:grid-cols-2">
            <article className="rounded-lg border bg-white p-4 shadow-sm">
              <h2 className="font-semibold text-slate-900">Stays and Ages</h2>
              <dl className="mt-3 space-y-3 text-sm">
                <Statistic
                  label="Stays per Guest"
                  value={data.stayStatistics}
                />
                <Statistic
                  label="Guest Age"
                  value={data.ageStatistics}
                />
              </dl>
            </article>
            <article className="rounded-lg border bg-white p-4 shadow-sm">
              <h2 className="font-semibold text-slate-900">Service Participation</h2>
              <dl className="mt-3 divide-y text-sm">
                {Object.entries(data.activityCountsByType).map(([type, count]) => {
                  const nights = data.activityNightsByType[type] ?? 0;
                  return (
                    <div
                      key={type}
                      className="flex justify-between py-2"
                    >
                      <dt>{type}</dt>
                      <dd>
                        {number(count)} attendance · {number(nights)} recorded nights ·{" "}
                        {nights ? number(count / nights) : "—"} per recorded night
                      </dd>
                    </div>
                  );
                })}
                {!Object.keys(data.activityCountsByType).length && (
                  <p>No activity attendance was recorded.</p>
                )}
              </dl>
            </article>
          </section>
          <section className="grid gap-6 lg:grid-cols-2">
            <article className="rounded-lg border bg-white p-4 shadow-sm">
              <h2 className="font-semibold text-slate-900">Stay Distribution</h2>
              <dl className="mt-3 divide-y text-sm">
                {data.stayDistribution.map((row) => (
                  <div
                    key={row.bucket}
                    className="flex justify-between py-2"
                  >
                    <dt>{row.bucket} nights</dt>
                    <dd>
                      {number(row.guestCount)} ({number(row.percentage)}%)
                    </dd>
                  </div>
                ))}
                <div className="flex justify-between py-2 font-semibold text-slate-900">
                  <dt>Total Guests</dt>
                  <dd>{number(stayDistributionTotal)}</dd>
                </div>
              </dl>
            </article>
            <article className="rounded-lg border bg-white p-4 shadow-sm">
              <h2 className="font-semibold text-slate-900">
                Returning Guests by Earlier Stay Year
              </h2>
              <dl className="mt-3 divide-y text-sm">
                {data.returningGuestCohorts.map((row) => (
                  <div
                    key={row.year}
                    className="flex justify-between py-2"
                  >
                    <dt>{row.year}</dt>
                    <dd>{number(row.guestCount)}</dd>
                  </div>
                ))}
                {!data.returningGuestCohorts.length && (
                  <p className="py-2 text-sm text-slate-600">
                    No earlier stay history for guests in this range.
                  </p>
                )}
              </dl>
            </article>
          </section>
          <section className="grid gap-6 lg:grid-cols-2">
            <article className="rounded-lg border bg-white p-4 shadow-sm">
              <h2 className="font-semibold text-slate-900">Gender Breakdown</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-slate-600">
                      <th>Gender</th>
                      <th>Guests</th>
                      <th>Stays</th>
                      <th>New</th>
                      <th>
                        Stays / Guest
                        <br />
                        <span className="font-normal">Mean · Median · Mode</span>
                      </th>
                      <th>
                        Age
                        <br />
                        <span className="font-normal">Mean · Median · Mode</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(data.genderBreakdown).map(([gender, row]) => (
                      <tr
                        key={gender}
                        className="border-b"
                      >
                        <td className="py-2">{gender}</td>
                        <td>{number(row.unique_guests)}</td>
                        <td>{number(row.stay_count)}</td>
                        <td>{number(row.new_guest_count)}</td>
                        <td>
                          {number(row.mean_stays)} · {number(row.median_stays)} ·{" "}
                          {number(row.mode_stays)}
                        </td>
                        <td>
                          {number(row.mean_age)} · {number(row.median_age)} · {number(row.mode_age)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </article>
            <article className="rounded-lg border bg-white p-4 shadow-sm">
              <h2 className="font-semibold text-slate-900">Suspension Follow-Up</h2>
              <p className="mt-3 text-sm text-slate-700">
                <strong>{number(data.suspensionFollowUp.guestsWhoseSuspensionEndedInRange)}</strong>{" "}
                guests had a suspension end in this range.{" "}
                <strong>{number(data.suspensionFollowUp.guestsWithNoLaterStayByPeriodEnd)}</strong>{" "}
                had no later recorded stay by the end of the period.
              </p>
              <p className="mt-2 text-xs text-slate-500">
                This is an observational indicator, not proof that a suspension caused a guest to
                stop staying.
              </p>
            </article>
          </section>
          <section className="rounded-lg border bg-white p-4 shadow-sm">
            <h2 className="font-semibold text-slate-900">Survey Origins</h2>
            <p className="mt-1 text-sm text-slate-600">
              Last permanent residence recorded in intake surveys for guests who stayed during this
              period.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-slate-600">
                    <th className="py-2">County</th>
                    <th className="py-2">State</th>
                    <th className="py-2 text-right">Guests</th>
                  </tr>
                </thead>
                <tbody>
                  {data.surveyOrigins.map((origin) => (
                    <tr
                      key={`${origin.county}-${origin.state}`}
                      className="border-b"
                    >
                      <td className="py-2">{origin.county}</td>
                      <td className="py-2">{origin.state ?? "—"}</td>
                      <td className="py-2 text-right">{number(origin.guestCount)}</td>
                    </tr>
                  ))}
                  {!data.surveyOrigins.length && (
                    <tr>
                      <td
                        className="py-2 text-slate-600"
                        colSpan={3}
                      >
                        No last-permanent-residence entries were recorded for guests in this period.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
}
export default ReportingPage;
