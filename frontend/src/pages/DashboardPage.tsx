import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { getFacilityReportingSummary } from "../api/reportingApi";
import "./facility-pages.css";

function DashboardPage() {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const report = useQuery({
    queryKey: ["dashboard-summary", today],
    queryFn: () => getFacilityReportingSummary(today, today),
  });
  const cards = report.data ? [
    ["Reservations", report.data.reservationCount],
    ["Checked in", report.data.checkedInCount],
    ["Actual stays", report.data.stayCount],
    ["No-shows", report.data.noShowCount],
  ] : [];

  return (
    <section className="facility-dashboard" aria-labelledby="dashboard-heading">
      <h1 id="dashboard-heading" className="facility-page__title">Dashboard</h1>
      <p className="facility-page__intro">Today&apos;s facility overview.</p>

      {report.isLoading && <p className="facility-report__loading mt-6">Loading today&apos;s overview…</p>}
      {report.isError && <p className="facility-report__error mt-6">Today&apos;s totals are unavailable for your role. Use the links below to continue with facility operations.</p>}
      {report.data && <section className="facility-report__cards mt-6" aria-label="Today&apos;s facility totals">
        {cards.map(([label, value]) => <article key={String(label)} className="facility-report__card">
          <p className="facility-report__metric-label">{label}</p>
          <p className="facility-report__metric-value">{Number(value).toLocaleString()}</p>
        </article>)}
      </section>}

      <section className="dashboard-actions" aria-label="Facility actions">
        <Link to="/reservations" className="dashboard-actions__link"><span>Guest List</span><small>Manage today&apos;s reservations and check-ins</small></Link>
        <Link to="/guests" className="dashboard-actions__link"><span>Guest Search</span><small>Find or manage a guest profile</small></Link>
        <Link to="/rooms" className="dashboard-actions__link"><span>Rooms</span><small>View room assignments and availability</small></Link>
        <Link to="/reporting" className="dashboard-actions__link"><span>Facility Reporting</span><small>Review a custom reporting period</small></Link>
      </section>
    </section>
  );
}

export default DashboardPage;
