import ReportChart from '../components/ReportChart';
import AssessmentBreakdown from '../components/AssessmentBreakdown';
import AdminDialog from '../components/ui/AdminDialog';
import { EmptyState, ErrorState, PageSkeleton, LoadingNotice } from '../components/ui/PageState';
import { formatDonorName } from '../services/staffNames';
import {
  Printer,
  FileText,
  ChevronDown,
  ChevronUp,
  LoaderCircle,
} from 'lucide-react';

import {

  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

import Sidebar from '../components/layout/Sidebar';
import Header from '../components/layout/Header';
import { BLOOD_TYPE_COLORS } from '../data/bloodTypeColors';
import { bloodTypeLabel, currentReportPeriod, defaultReportCustomization, reportBloodTypes, reportMonths, reportPeriodLabel, reportSections } from '../services/systemReportsApi';
import { useSystemReports } from '../services/useSystemReports';
import '../styles/system-reports.css';

function SystemReports() {
  return <SystemReportsView remote={useSystemReports()} />;
}

export function SystemReportsView({ remote }) {
  const { month: selectedMonth, year: selectedYear, bloodType = '', eventId = '', events = [], snapshot, loading, error, model,
    customization = defaultReportCustomization(), customizationDraft, customizationError } = remote;
  const visible = (section) => customization.sections[section];
  const months = reportMonths;
  const currentYear = Number(currentReportPeriod().year);
  const report = snapshot?.data;
  const monthlyNotes = report?.notes ?? '';
  const reportData = report ? {
    totalDonors: report.donor_summary.total,
    completedDonations: report.donation_summary.completed,
    forVerification: report.donation_summary.for_verification,
    rejected: report.donation_summary.rejected,
    vouchersRedeemed: report.rewards_summary.total_redemptions,
    pointsUsed: report.rewards_summary.points_redeemed,
  } : null;
  const donationActivity = report?.weekly_donations ?? [];
  const bloodTypeDistribution = report?.blood_types ?? [];
  const completedDonations = report?.completed_donations ?? [];
  const rewardRedemptions = report?.reward_redemptions ?? [];
  const periodLabel = reportPeriodLabel(snapshot?.period ?? `${selectedYear}-${selectedMonth}`);
  const appliedBloodType = bloodTypeLabel(snapshot?.filters?.blood_type);
  const appliedEvent = snapshot?.filters?.event_title ?? 'All Events';
  const pendingChanges = !!snapshot && (snapshot.period !== `${selectedYear}-${selectedMonth}`
    || (snapshot.filters?.blood_type ?? '') !== bloodType || (snapshot.filters?.event_id ?? '') !== eventId);
  const printable = model.canPrint();
  const generatedLabel = snapshot ? new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(snapshot.generated_at)) : '';

  // ============================================================
  // Helpers
  // ============================================================

  const formatDate = (dateString) => {
    const date = new Date(`${dateString}T00:00:00`);

    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  };

  // ============================================================
  // Print
  // Browser print dialog can also Save as PDF.
  // ============================================================

  const handlePrint = () => {
    model.print();
  };

  return (
    <div className={`system-reports-page flex min-h-screen bg-page${printable ? '' : ' report-unavailable'}`}>
      {/* Hidden when printing */}
      <div className="print:hidden">
        <Sidebar />
      </div>

      <main className="min-w-0 flex-1">
        {/* Hidden when printing */}
        <div className="print:hidden">
          <Header
            title="System Reports"
            description="View and print monthly LifeFlow administrative reports."
          />
        </div>

        <div className="p-4 lg:p-8 print:p-0">
          {/* ==================================================
              Page Controls
              ================================================== */}
          <section className="mb-6 flex flex-wrap items-end justify-between gap-4 print:hidden">
            <div>
              <h2 className="text-lg font-bold text-gray-800">
                Monthly Report
              </h2>

              <p className="mt-1 text-sm text-gray-400">
                Select the report filters, then apply them together.
              </p>
            </div>

            <div className="flex flex-wrap gap-3">
              <select
                aria-label="Report month"
                value={selectedMonth}
                onChange={(event) =>
                  model.setFilters({ month: event.target.value })
                }
                className="h-11 rounded-xl border border-gray-200 bg-white px-4 text-sm text-gray-600 outline-none focus:border-primary"
              >
                {months.map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>

              <div role="group" aria-label="Report year" className="flex h-11 shrink-0 items-center rounded-xl border border-gray-200 bg-white">
                <button type="button" aria-label="Previous year" disabled={Number(selectedYear) <= 2000}
                  onClick={() => model.setFilters({ year: String(Number(selectedYear) - 1) })}
                  className="flex h-full w-11 items-center justify-center rounded-l-xl text-gray-600 transition hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50">
                  <ChevronDown size={18} aria-hidden="true" />
                </button>
                <span className="w-16 text-center text-sm font-semibold tabular-nums text-gray-700">{selectedYear}</span>
                <button type="button" aria-label="Next year" disabled={Number(selectedYear) >= currentYear + 1}
                  onClick={() => model.setFilters({ year: String(Number(selectedYear) + 1) })}
                  className="flex h-full w-11 items-center justify-center rounded-r-xl text-gray-600 transition hover:bg-gray-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-50">
                  <ChevronUp size={18} aria-hidden="true" />
                </button>
              </div>

              <select aria-label="Blood Type" value={bloodType} onChange={(event) => model.setFilters({ bloodType: event.target.value })}
                className="h-11 rounded-xl border border-gray-200 bg-white px-4 text-sm text-gray-600 outline-none focus:border-primary">
                <option value="">All Blood Types</option>
                {reportBloodTypes.map((type) => <option key={type} value={type}>{bloodTypeLabel(type)}</option>)}
              </select>
              <select aria-label="Donation Event" value={eventId} onChange={(event) => model.setFilters({ eventId: event.target.value })}
                className="h-11 max-w-full rounded-xl border border-gray-200 bg-white px-4 text-sm text-gray-600 outline-none focus:border-primary">
                <option value="">All Events</option>
                {events.map((event) => <option key={event.id} value={event.id}>{event.title}</option>)}
              </select>
              <button type="button" onClick={() => model.applyFilters()} disabled={loading}
                className="h-11 rounded-xl bg-primary px-4 text-sm font-semibold text-white hover:bg-primary-hover disabled:opacity-50">Apply Filters</button>
              <button type="button" onClick={() => model.resetFilters()} disabled={loading}
                className="h-11 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-600 disabled:opacity-50">Reset Filters</button>
              <button type="button" onClick={() => model.openCustomization()}
                className="h-11 rounded-xl border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-600">Customize Report</button>
              <button
                type="button"
                onClick={handlePrint}
                disabled={!printable}
                className="flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white transition hover:bg-primary-hover disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Printer size={17} aria-hidden="true" />
                Print / Save Report
              </button>
            </div>
          </section>
          {customizationDraft && <div className="print:hidden"><AdminDialog title="Customize Report" onClose={() => model.cancelCustomization()}>
            <form onSubmit={(event) => { event.preventDefault(); model.applyCustomization(); }} className="space-y-4">
              <label className="block text-sm font-semibold">Report title (120 characters)
                <input autoFocus maxLength={120} value={customizationDraft.title} onChange={(event) => model.editCustomization({ title: event.target.value })}
                  className="mt-1 w-full rounded-xl border border-gray-200 p-3 font-normal" />
              </label>
              <label className="block text-sm font-semibold">Report description (optional, 1,000 characters)
                <textarea maxLength={1000} rows={3} value={customizationDraft.description} onChange={(event) => model.editCustomization({ description: event.target.value })}
                  className="mt-1 w-full rounded-xl border border-gray-200 p-3 font-normal" />
              </label>
              <fieldset className="space-y-2"><legend className="mb-2 text-sm font-semibold">Include sections (select at least one)</legend>
                {reportSections.map(([key, label]) => <label key={key} className="flex items-center gap-3 text-sm">
                  <input type="checkbox" checked={customizationDraft.sections[key]} onChange={(event) => model.editCustomization({
                    sections: { ...customizationDraft.sections, [key]: event.target.checked },
                  })} className="h-4 w-4 accent-primary" />{label}
                </label>)}
              </fieldset>
              <label className="block text-sm font-semibold">Additional Remarks (optional, 2,000 characters)
                <textarea maxLength={2000} rows={3} value={customizationDraft.remarks} onChange={(event) => model.editCustomization({ remarks: event.target.value })}
                  className="mt-1 w-full rounded-xl border border-gray-200 p-3 font-normal" />
              </label>
              <p className="text-xs text-gray-500">Remarks are separate from system-generated Monthly Notes. Reset restores customization defaults; apply to update the preview.</p>
              {customizationError && <p role="alert" className="text-sm text-red-600">{customizationError}</p>}
              <div className="flex flex-wrap gap-3">
                <button type="submit" className="rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white hover:bg-primary-hover">Apply Customization</button>
                <button type="button" onClick={() => model.cancelCustomization()} className="rounded-xl border border-gray-200 px-4 py-3 text-sm">Cancel</button>
                <button type="button" onClick={() => model.resetCustomization()} className="rounded-xl border border-gray-200 px-4 py-3 text-sm">Reset Customization</button>
              </div>
            </form>
          </AdminDialog></div>}

          <p role="status" className="mb-4 flex items-start gap-2 text-sm text-gray-500 print:hidden">
            <span>{loading ? 'Loading selected report.' : snapshot ? `Showing ${periodLabel}: ${appliedBloodType}; ${appliedEvent}.` : 'Apply filters to prepare the report.'} {pendingChanges ? 'Filter changes are not applied. ' : ''}Use Print / Save Report to print or choose Save as PDF in the browser print dialog.</span>
            <LoaderCircle size={16} role="img" aria-label="Refreshing report" aria-hidden={!loading}
              className={`mt-0.5 shrink-0 ${loading ? 'motion-safe:animate-spin text-gray-400' : 'opacity-0'}`} />
          </p>
          <div className="print:hidden"><LoadingNotice requestKey={JSON.stringify(remote.requestedFilters)} loading={loading} hasData={!!report} /></div>{!printable && <p className="report-print-status">The selected report is not ready. Finish loading or retry before printing.</p>}
          {error && <div className="mb-4 print:hidden"><ErrorState title="Unable to load System Reports" description={error} compact={!!report} status={remote.errorStatus} busy={loading} onRetry={() => model.load()} /></div>}
          {loading && !report && <div className="print:hidden"><PageSkeleton variant="report" /></div>}
          {report && <>
          {/* ==================================================
              Printable Report
              ================================================== */}
          <section
            id="monthly-report"
            aria-busy={loading}
            className="mx-auto max-w-7xl space-y-6 rounded-2xl border border-gray-200 bg-white p-4 lg:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0"
          >
            {/* Report Header */}
            <header className="border-b border-gray-200 pb-6 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl lf-icon-brand print:hidden">
                <FileText size={23} aria-hidden="true" />
              </div>

              <h1 className="mt-3 text-2xl font-bold text-gray-900">
                {customization.title}
              </h1>

              <h2 className="mt-1 text-lg font-semibold text-gray-700">
                System Reports
              </h2>

              <p className="mt-1 text-sm text-gray-400">
                {periodLabel}
              </p>
              {customization.description && <p className="report-custom-text mt-3 text-sm text-gray-600">{customization.description}</p>}
              <p className="mt-2 text-sm text-gray-600">Blood Type: {appliedBloodType} · Donation Event: {appliedEvent}</p>
              <p className="mt-2 text-xs text-gray-500">Donor Summary: all current active registered donors. Rewards: period-wide, independent of blood type and event.</p>
            </header>

            {/* ==================================================
                Minimalist Report Summary
                ================================================== */}
            {(visible('donors') || visible('donations') || visible('rewards')) && <section className="report-summary grid gap-6 lg:grid-cols-3">
            {/* Donor Summary */}
            {visible('donors') && <article>
                <h3 className="mb-3 border-b border-gray-200 pb-2 text-sm font-bold uppercase tracking-wide text-gray-500">
                Donor Summary
                </h3>

                <div className="space-y-2">
                <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-500">
                    Total Donors (Current Active Accounts)
                    </span>

                    <span className="font-bold text-gray-800">
                    {reportData.totalDonors}
                    </span>
                </div>

                <AssessmentBreakdown counts={report.assessment_counts} total={reportData.totalDonors} />
                </div>
            </article>}

            {/* Donation Summary */}
            {visible('donations') && <article>
                <h3 className="mb-3 border-b border-gray-200 pb-2 text-sm font-bold uppercase tracking-wide text-gray-500">
                Donation Summary
                </h3>
                <p className="mb-3 text-xs text-gray-500">Applied blood type and event. Participations: joined in period; completions: verified in period.</p>

                <div className="space-y-2">
                <div className="flex justify-between gap-4 text-sm"><span className="text-gray-500">Total Participations</span><strong>{report.donation_summary.total}</strong></div>
                <div className="flex justify-between gap-4 text-sm"><span className="text-gray-500">Needs Revision</span><strong>{report.donation_summary.needs_revision}</strong></div>
                <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-500">
                    Completed Donations
                    </span>

                    <span className="font-bold text-gray-800">
                    {reportData.completedDonations}
                    </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-500">
                    For Verification
                    </span>

                    <span className="font-bold text-gray-800">
                    {reportData.forVerification}
                    </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-500">
                    Rejected
                    </span>

                    <span className="font-bold text-gray-800">
                    {reportData.rejected}
                    </span>
                </div>
                </div>
            </article>}

            {/* Rewards Summary */}
            {visible('rewards') && <article>
                <h3 className="mb-3 border-b border-gray-200 pb-2 text-sm font-bold uppercase tracking-wide text-gray-500">
                Rewards Summary
                </h3>
                <p className="mb-3 text-xs text-gray-500">Period-wide; independent of blood type and event.</p>

                <div className="space-y-2">
                <div className="flex justify-between gap-4 text-sm"><span className="text-gray-500">Points Issued</span><strong>{report.rewards_summary.points_issued.toLocaleString()}</strong></div>
                <div className="flex justify-between gap-4 text-sm"><span className="text-gray-500">Most Redeemed Reward</span><strong className="max-w-40 text-right">{report.rewards_summary.most_redeemed_reward ?? 'None this month'}</strong></div>
                <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-500">
                    Total Redemptions
                    </span>

                    <span className="font-bold text-gray-800">
                    {reportData.vouchersRedeemed}
                    </span>
                </div>

                <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-500">
                    Points Redeemed
                    </span>

                    <span className="font-bold text-gray-800">
                    {reportData.pointsUsed.toLocaleString()}
                    </span>
                </div>
                </div>
            </article>}
            </section>}

            {/* ==================================================
                Charts
                ================================================== */}
            {(visible('activity') || visible('blood')) && <section className="report-charts grid gap-6 xl:grid-cols-2">
              {/* Donation Activity */}
              {visible('activity') && <article className="rounded-xl border border-gray-200 p-5">
                <h3 className="font-bold text-gray-800">
                  Donation Activity
                </h3>

                <p className="mt-1 text-sm text-gray-400">
                  Completed donations by week: days 1-7, 8-14, 15-21, 22-28, and 29-month end.
                </p>

                <div className="mt-5 h-72">
                  <ReportChart>
                    <BarChart data={donationActivity}>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                      />

                      <XAxis
                        dataKey="week"
                        tick={{ fontSize: 12 }}
                      />

                      <YAxis
                        allowDecimals={false}
                        tick={{ fontSize: 12 }}
                      />

                      <Tooltip />

                      <Bar
                        isAnimationActive={false}
                        dataKey="donations"
                        fill="var(--color-primary)"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ReportChart>
                </div>
                <p className="mt-3 text-xs text-gray-600">{donationActivity.map((week) => week.week + ': ' + week.donations).join(' / ')}</p>
              </article>}

              {/* Blood Type Distribution */}
{visible('blood') && <article className="rounded-xl border border-gray-200 p-5">
  <h3 className="font-bold text-gray-800">
    Blood Type Distribution
  </h3>

  <p className="mt-1 text-sm text-gray-400">
    Matching completed donations, grouped by current saved blood type. Unknown types are omitted.
  </p>

  <div className="mt-5 flex flex-col items-center gap-5 lg:flex-row">
    {/* Pie Chart */}
    <div className="h-64 w-full lg:w-[60%]">
      {!bloodTypeDistribution.some((entry) => entry.value > 0) ? <EmptyState title="No known blood types in matching donations" /> :
      <ReportChart>
        <PieChart>
          <Pie
            isAnimationActive={false}
            data={bloodTypeDistribution}
            dataKey="value"
            nameKey="name"
            innerRadius={50}
            outerRadius={85}
            paddingAngle={2}
          >
            {bloodTypeDistribution.map((entry) => (
              <Cell
                key={entry.name}
                fill={BLOOD_TYPE_COLORS[entry.name]}
              />
            ))}
          </Pie>

          <Tooltip />
        </PieChart>
      </ReportChart>}
    </div>

                    {/* Blood Type Legend */}
                    <div className="grid w-full grid-cols-2 gap-3 lg:w-[40%]">
                    {bloodTypeDistribution.map((bloodType) => (
                        <div
                        key={bloodType.name}
                        className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2"
                        >
                        <div className="flex items-center gap-2">
                            <span
                            className="h-3 w-3 rounded-full"
                            style={{
                                backgroundColor: BLOOD_TYPE_COLORS[bloodType.name],
                            }}
                            />

                            <span className="text-sm font-semibold text-gray-700">
                            {bloodType.name}
                            </span>
                        </div>

                        <span className="text-sm font-bold text-gray-800">
                            {bloodType.value}
                        </span>
                        </div>
                    ))}
                    </div>
                </div>
                </article>}
            </section>}

            {/* ==================================================
                Completed Donations Table
                ================================================== */}
            {visible('completed') && <section>
              <h3 className="mb-4 text-sm font-bold uppercase tracking-wide text-gray-500">
                Completed Donations (Recent Records)
              </h3>
              <p className="mb-3 text-xs text-gray-500">Showing {completedDonations.length} of {reportData.completedDonations} matching completed donations (up to 20 most recent).</p>

              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="w-full min-w-[640px] table-fixed text-left">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="w-[28%] px-4 py-3 text-xs font-semibold uppercase text-gray-400">
                        Donor
                      </th>

                      <th className="w-[14%] px-4 py-3 text-xs font-semibold uppercase text-gray-400">
                        Blood Type
                      </th>

                      <th className="w-[38%] px-4 py-3 text-xs font-semibold uppercase text-gray-400">
                        Event
                      </th>

                      <th className="w-[20%] px-4 py-3 text-xs font-semibold uppercase text-gray-400">
                        Date
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {completedDonations.length === 0 && <tr><td colSpan={4}><EmptyState title="No matching completed donations" description="No dated, trusted completions match the applied period, blood type and event." /></td></tr>}
                    {completedDonations.map((donation) => (
                      <tr
                        key={donation.id}
                        className="border-t border-gray-100"
                      >
                        <td className="break-words px-4 py-4 font-semibold text-gray-800">
                          {formatDonorName(donation.donor)}
                        </td>

                        <td className="px-4 py-4 text-sm text-gray-600">
                          {donation.bloodType ?? 'Unknown'}
                        </td>

                        <td className="break-words px-4 py-4 text-sm text-gray-500">
                          {donation.event}
                        </td>

                        <td className="px-4 py-4 text-sm text-gray-500">
                          {formatDate(donation.date)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>}

            {/* ==================================================
                Reward Redemptions Table
                ================================================== */}
            {visible('redemptions') && <section>
              <h3 className="mb-4 text-sm font-bold uppercase tracking-wide text-gray-500">
                Reward Redemptions (Recent Records)
              </h3>
              <p className="mb-3 text-xs text-gray-500">Period-wide: showing {rewardRedemptions.length} of {reportData.vouchersRedeemed} redemptions (up to 20 most recent); independent of blood type and event.</p>

              <div className="overflow-x-auto rounded-xl border border-gray-200">
                <table className="w-full min-w-[640px] table-fixed text-left">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="w-[28%] px-4 py-3 text-xs font-semibold uppercase text-gray-400">
                        Donor
                      </th>

                      <th className="w-[32%] px-4 py-3 text-xs font-semibold uppercase text-gray-400">
                        Voucher
                      </th>

                      <th className="w-[18%] px-4 py-3 text-xs font-semibold uppercase text-gray-400">
                        Points
                      </th>

                      <th className="w-[22%] px-4 py-3 text-xs font-semibold uppercase text-gray-400">
                        Date
                      </th>
                    </tr>
                  </thead>

                  <tbody>
                    {rewardRedemptions.length === 0 && <tr><td colSpan={4}><EmptyState title="No reward redemptions this month" description="No voucher purchases with matching points debits were recorded in this period." /></td></tr>}
                    {rewardRedemptions.map((redemption) => (
                      <tr
                        key={redemption.id}
                        className="border-t border-gray-100"
                      >
                        <td className="break-words px-4 py-4 font-semibold text-gray-800">
                          {formatDonorName(redemption.donor)}
                        </td>

                        <td className="break-words px-4 py-4 text-sm text-gray-500">
                          {redemption.voucher}
                        </td>

                        <td className="px-4 py-4 text-sm font-semibold text-gray-700">
                          {redemption.pointsUsed}
                        </td>

                        <td className="px-4 py-4 text-sm text-gray-500">
                          {formatDate(redemption.date)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>}

            {/* ==================================================
                Report Footer
                ================================================== */}
            {visible('notes') && <section className="text-sm text-gray-600">
              <h3 className="mb-2 font-bold">Monthly Notes</h3>
              <p>{monthlyNotes}</p>
            </section>}
            {customization.remarks && <section className="text-sm text-gray-600">
              <h3 className="mb-2 font-bold">Additional Remarks</h3>
              <p className="report-custom-text">{customization.remarks}</p>
            </section>}
            <footer className="border-t border-gray-200 pt-5 text-center">
              <p className="mb-2 text-xs text-gray-500">Generated on: {generatedLabel} (Philippine time, UTC+8)</p>
              <p className="text-xs text-gray-400">
                LifeFlow System Reports
              </p>

              <p className="mt-1 text-xs text-gray-400">
                Report Period: {periodLabel}
              </p>
            </footer>
          </section>
          </>}
        </div>
      </main>
    </div>
  );
}

export default SystemReports;
