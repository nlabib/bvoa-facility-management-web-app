import { useQuery } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { useMemo, useState, type SubmitEvent } from "react";
import { getAdminAccess } from "../api/adminAccessApi";
import { listAccessibleFacilities } from "../api/facilitySelectionApi";
import { getAllFacilitiesReportingSummary, getFacilityReportingSummary } from "../api/reportingApi";
import type { FacilityReportingSummary, Statistics } from "../api/reportingApi";
import { facilityId as sessionFacilityId } from "../services/rpc";
import "./reporting.css";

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
    <section className="ui-card">
      <h2 className="font-semibold text-slate-900">Period Comparison</h2>
      <p className="report-description">Current period compared with the optional second period.</p>
      <dl className="report-list">
        {rows.map(([label, now, then]) => (
          <div
            key={label}
            className="report-list__row report-list__row--comparison"
          >
            <dt>{label}</dt>
            <dd>
              {number(now)} vs {number(then)}{" "}
              <span
                className={
                  now === then
                    ? "report-change--equal"
                    : now > then
                      ? "report-change--increase"
                      : "report-change--decrease"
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
  const adminAccess = useQuery({
    queryKey: ["facility-admin-access"],
    queryFn: getAdminAccess,
    retry: false,
  });
  const isAdmin = !!(adminAccess.data?.canConfigureFacility || adminAccess.data?.canManageStaff);
  const facilities = useQuery({
    queryKey: ["accessible-facilities"],
    queryFn: listAccessibleFacilities,
  });
  // Admins may report on any facility they can access; everyone else reports
  // on the facility selected for this session.
  const [selectedFacilityId, setSelectedFacilityId] = useState<number | "all">(
    sessionFacilityId ?? "all",
  );
  const [activeFacilityId, setActiveFacilityId] = useState<number | "all" | null>(null);
  const isAllFacilitiesReport = activeFacilityId === "all";
  const reportFacilityId = typeof activeFacilityId === "number" ? activeFacilityId : undefined;
  const reportScope = activeFacilityId ?? "session";
  const report = useQuery({
    queryKey: ["facility-report", reportScope, activeRange],
    queryFn: () =>
      isAllFacilitiesReport
        ? getAllFacilitiesReportingSummary(activeRange!.start, activeRange!.end)
        : getFacilityReportingSummary(activeRange!.start, activeRange!.end, reportFacilityId),
    enabled: activeRange !== null,
  });
  const comparison = useQuery({
    queryKey: ["facility-report", reportScope, activeCompare],
    queryFn: () =>
      isAllFacilitiesReport
        ? getAllFacilitiesReportingSummary(activeCompare!.start, activeCompare!.end)
        : getFacilityReportingSummary(activeCompare!.start, activeCompare!.end, reportFacilityId),
    enabled: activeCompare !== null,
  });
  const activeFacilityName = isAllFacilitiesReport
    ? "All facilities"
    : facilities.data?.find((facility) => facility.id === (activeFacilityId ?? sessionFacilityId))
        ?.name ?? `Facility ${activeFacilityId ?? sessionFacilityId}`;
  const loadReport = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (startDate <= endDate && (!compareStart || compareStart <= compareEnd)) {
      setActiveFacilityId(isAdmin ? selectedFacilityId : null);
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
    <main className="report-print-root report-layout">
      <div className="report-header">
        <div>
          <h1 className="report-title">Facility Reporting</h1>
          <p className="report-description">
            Selected-period service, guest, demographic, and return-history measures.
          </p>
          {data && activeRange && (
            <p className="report-print-period">
              {activeFacilityName ? `${activeFacilityName} · ` : ""}Report period:{" "}
              {displayDate(activeRange.start)} – {displayDate(activeRange.end)}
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
          title={data ? `Print report: ${activeFacilityName}` : "Run a report first, then print it"}
          className="report-print-button"
        >
          <Printer
            aria-hidden="true"
            className="report-print-button__icon"
          />
          {data ? `Print Report · ${activeFacilityName}` : "Print Report"}
        </button>
      </div>
      <form
        onSubmit={loadReport}
        className="report-filters"
      >
        {isAdmin && (
          <label className="ui-form-label">
            Facility
            <select
              className="ui-input"
              value={selectedFacilityId}
              disabled={!facilities.data?.length}
              onChange={(e) =>
                setSelectedFacilityId(e.target.value === "all" ? "all" : Number(e.target.value))
              }
            >
              <option value="all">All facilities</option>
              {facilities.isLoading && <option value="">Loading facilities…</option>}
              {facilities.isError && <option value="">Unable to load facilities</option>}
              {facilities.data?.map((facility) => (
                <option
                  key={facility.id}
                  value={facility.id}
                >
                  {facility.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="ui-form-label">
          Start Date
          <input
            className="ui-input"
            type="date"
            value={startDate}
            max={endDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </label>
        <label className="ui-form-label">
          End Date
          <input
            className="ui-input"
            type="date"
            value={endDate}
            min={startDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </label>
        <label className="ui-form-label">
          Compare From (Optional)
          <input
            className="ui-input"
            type="date"
            value={compareStart}
            max={compareEnd || undefined}
            onChange={(e) => setCompareStart(e.target.value)}
          />
        </label>
        <label className="ui-form-label">
          Compare To (Optional)
          <input
            className="ui-input"
            type="date"
            value={compareEnd}
            min={compareStart || undefined}
            onChange={(e) => setCompareEnd(e.target.value)}
          />
        </label>
        <button
          className="report-submit"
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
          className="report-error"
        >
          Unable to load the report. Confirm that your role has the REPORT_VIEW permission.
        </p>
      )}
      <section className="report-metrics">
        {cards.map(([label, value]) => (
          <article
            key={String(label)}
            className="ui-card"
          >
            <p className="text-sm text-slate-600">{label}</p>
            <p className="report-metric-value">
              {number(typeof value === "number" ? value : null)}
            </p>
          </article>
        ))}
      </section>
      {!data && !report.isFetching && (
        <p className="report-empty">
          Choose a date range and select Run report to load reporting data.
        </p>
      )}
      {data && (
        <>
          <Comparison
            current={data}
            previous={comparison.data}
          />
          <section className="report-grid">
            <article className="ui-card">
              <h2 className="font-semibold text-slate-900">Stays and Ages</h2>
              <dl className="report-statistics">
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
            <article className="ui-card">
              <h2 className="font-semibold text-slate-900">Service Participation</h2>
              <dl className="report-list">
                {Object.entries(data.activityCountsByType).map(([type, count]) => {
                  const nights = data.activityNightsByType[type] ?? 0;
                  return (
                    <div
                      key={type}
                      className="report-list__row"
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
          <section className="report-grid">
            <article className="ui-card">
              <h2 className="font-semibold text-slate-900">Stay Distribution</h2>
              <dl className="report-list">
                {data.stayDistribution.map((row) => (
                  <div
                    key={row.bucket}
                    className="report-list__row"
                  >
                    <dt>{row.bucket} nights</dt>
                    <dd>
                      {number(row.guestCount)} ({number(row.percentage)}%)
                    </dd>
                  </div>
                ))}
                <div className="report-list__row report-list__total">
                  <dt>Total Guests</dt>
                  <dd>{number(stayDistributionTotal)}</dd>
                </div>
              </dl>
            </article>
            <article className="ui-card">
              <h2 className="font-semibold text-slate-900">
                Returning Guests by Earlier Stay Year
              </h2>
              <dl className="report-list">
                {data.returningGuestCohorts.map((row) => (
                  <div
                    key={row.year}
                    className="report-list__row"
                  >
                    <dt>{row.year}</dt>
                    <dd>{number(row.guestCount)}</dd>
                  </div>
                ))}
                {!data.returningGuestCohorts.length && (
                  <p className="report-list__empty">
                    No earlier stay history for guests in this range.
                  </p>
                )}
              </dl>
            </article>
          </section>
          <section className="report-grid">
            <article className="ui-card">
              <h2 className="font-semibold text-slate-900">Gender Breakdown</h2>
              <div className="mt-3 overflow-x-auto">
                <table className="ui-table-plain">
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
            <article className="ui-card">
              <h2 className="font-semibold text-slate-900">Suspension Follow-Up</h2>
              <p className="report-follow-up">
                <strong>{number(data.suspensionFollowUp.guestsWhoseSuspensionEndedInRange)}</strong>{" "}
                guests had a suspension end in this range.{" "}
                <strong>{number(data.suspensionFollowUp.guestsWithNoLaterStayByPeriodEnd)}</strong>{" "}
                had no later recorded stay by the end of the period.
              </p>
              <p className="report-follow-up__note">
                This is an observational indicator, not proof that a suspension caused a guest to
                stop staying.
              </p>
            </article>
          </section>
          <section className="ui-card">
            <h2 className="font-semibold text-slate-900">Survey Origins</h2>
            <p className="report-description">
              Last permanent residence recorded in intake surveys for guests who stayed during this
              period.
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="ui-table-plain">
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
