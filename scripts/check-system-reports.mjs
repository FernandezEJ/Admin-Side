import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

export async function checkSystemReports(server) {
  const { createSystemReports, currentReportPeriod, reportPeriodLabel, reportSections, defaultReportCustomization } =
    await server.ssrLoadModule('/src/services/systemReportsApi.js');
  const { SystemReportsView } = await server.ssrLoadModule('/src/pages/SystemReports.jsx');
  const { AdminSessionContext } = await server.ssrLoadModule('/src/auth/useAdminSession.js');
  const { createAdminSession } = await server.ssrLoadModule('/src/auth/adminSession.js');
  const { BLOOD_TYPE_COLORS } = await server.ssrLoadModule('/src/data/bloodTypeColors.js');
  const render = (remote) => renderToString(React.createElement(MemoryRouter, null,
    React.createElement(AdminSessionContext.Provider, { value: { role: 'super_admin', isSuperAdmin: true,
      currentAdmin: { name: 'Reviewer' } } }, React.createElement(SystemReportsView, { remote })))).replace(/<!--.*?-->/g, '');
  const fixture = (period = '2026-09', empty = false, filters = { blood_type: null, event_id: null, event_title: null }) =>
    ({ period, generated_at: '2026-09-30T16:15:00Z', filters,
      events: [{ id: '42', title: 'Historical Drive' }, { id: 'red-cross-dagupan', title: 'Permanent facility' }], data: {
        donor_summary: { total: 12, eligible: 3, not_eligible: 2 },
        donation_summary: { total: 8, completed: empty ? 0 : 25, for_verification: 2, needs_revision: 1, rejected: 0 },
        rewards_summary: { points_issued: 1500, total_redemptions: 22, points_redeemed: 2200, most_redeemed_reward: 'Owned Grocery' },
        weekly_donations: Array.from({ length: 5 }, (_, index) => ({ week: 'Week ' + (index + 1), donations: empty ? 0 : 5 })),
        blood_types: Object.keys(BLOOD_TYPE_COLORS).reverse().map((name, index) => ({ name, value: empty ? 0 : index })),
        completed_donations: empty ? [] : [{ id: 'participation-1', donor: '<script>Real Donor</script>',
          bloodType: null, event: 'Historical Drive', date: period + '-01' }],
        reward_redemptions: [{ id: 1, donor: 'Real Donor', voucher: 'Owned Grocery', pointsUsed: 100, date: period + '-01' }],
        notes: 'System notes remain intact. Tables show up to 20 recent records each.',
      } });
  const descendants = (element) => React.isValidElement(element)
    ? [element, ...React.Children.toArray(element.props.children).flatMap(descendants)] : [];
  const control = (remote, label) => descendants(SystemReportsView({ remote })).find((node) =>
    node.props['aria-label'] === label || (node.type === 'button' && React.Children.toArray(node.props.children).includes(label)));
  const css = readFileSync('src/styles/system-reports.css', 'utf8');
  for (const value of ['@media print', 'A4 portrait', '.report-unavailable #monthly-report', '.report-print-chart',
    '.report-screen-chart', 'table-header-group', 'min-width: 0', 'overflow-wrap: anywhere']) assert.ok(css.includes(value), value);
  assert.deepEqual(currentReportPeriod(new Date('2026-09-30T16:00:00Z')), { year: '2026', month: '10' });
  assert.equal(reportPeriodLabel('2026-09'), 'September 2026');
  assert.equal(reportPeriodLabel('2026-13'), '');

  const originalFetch = globalThis.fetch;
  let reply = fixture();
  let status = 200;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    const path = new URL(url);
    assert.equal(path.pathname, '/api/admin/system-reports');
    assert.equal(options.method, 'GET');
    assert.equal(options.headers.Authorization, 'Bearer report-token');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.body, undefined);
    calls.push(path);
    return Response.json(reply, { status });
  };
  try {
    let prints = 0;
    const model = createSystemReports((operation) => operation('report-token'), undefined,
      { year: '2026', month: '09' }, () => { prints++; });
    const remote = () => ({ ...model.getSnapshot(), model });
    assert.ok(render(remote()).includes('Loading page'));
    assert.equal(model.print(), false);
    await model.load();
    assert.equal(calls.at(-1).searchParams.has('blood_type'), false);
    assert.equal(calls.at(-1).searchParams.has('event_id'), false);
    let html = render(remote());
    for (const label of ['LifeFlow System Report', 'September 2026', 'Points Issued', 'Total Participations',
      '1,500', 'Owned Grocery', 'Generated on:', 'Oct 1, 2026', 'Unknown', 'Recent Records', 'Week 5',
      'Report year', 'Report month', 'Blood Type', 'Donation Event', 'Apply Filters', 'Reset Filters',
      'Customize Report', 'Print / Save Report', 'Showing 1 of 25 matching completed donations',
      'Period-wide: showing 1 of 22 redemptions', 'Current Active Accounts']) assert.ok(html.includes(label), label);
    assert.equal(descendants(SystemReportsView({ remote: remote() })).filter((node) => node.type === 'select').length, 3);
    assert.ok(html.includes('&lt;script&gt;Real Donor&lt;/script&gt;') && !html.includes('<script>Real Donor'));
    for (const [type, color] of Object.entries(BLOOD_TYPE_COLORS)) assert.ok(html.includes(type) && html.includes('background-color:' + color));
    const printable = () => render(remote()).slice(render(remote()).indexOf('id="monthly-report"'));
    assert.ok(!printable().includes('<select') && !printable().includes('<button') && !printable().includes('<nav'));
    assert.equal((printable().match(/report-print-chart/g) ?? []).length, 2);
    const beforePrint = JSON.stringify(remote().snapshot);
    control(remote(), 'Print / Save Report').props.onClick();
    assert.equal(prints, 1);
    assert.equal(JSON.stringify(remote().snapshot), beforePrint);

    // Draft controls cannot silently change the report being previewed/printed.
    const beforeCalls = calls.length;
    control(remote(), 'Report month').props.onChange({ target: { value: '08' } });
    control(remote(), 'Previous year').props.onClick();
    control(remote(), 'Blood Type').props.onChange({ target: { value: 'A' } });
    control(remote(), 'Donation Event').props.onChange({ target: { value: '42' } });
    assert.equal(remote().year, '2025');
    assert.equal(remote().month, '08');
    assert.equal(calls.length, beforeCalls);
    assert.ok(render(remote()).includes('Filter changes are not applied'));
    assert.ok(printable().includes('September 2026') && printable().includes('Blood Type: All Blood Types'));
    assert.equal(model.print(), true, 'Printing uses the applied report while controls have draft changes');
    reply = fixture('2025-08', false, { blood_type: 'A', event_id: '42', event_title: 'Historical Drive' });
    const applying = control(remote(), 'Apply Filters').props.onClick();
    assert.equal(model.canPrint(), false);
    assert.ok(!render(remote()).includes('id="monthly-report"'), 'No stale statistics during filter requests');
    await applying;
    assert.equal(calls.at(-1).searchParams.get('year'), '2025');
    assert.equal(calls.at(-1).searchParams.get('month'), '08');
    assert.equal(calls.at(-1).searchParams.get('blood_type'), 'A');
    assert.equal(calls.at(-1).searchParams.get('event_id'), '42');
    assert.ok(printable().includes('A (A+ and A-)') && printable().includes('Donation Event: Historical Drive'));
    assert.ok(!render(remote()).includes('Filter changes are not applied'));
    assert.equal(prints, 2, 'Applying filters never opens print');
    control(remote(), 'Next year').props.onClick();
    assert.equal(remote().year, '2026');
    assert.equal(remote().month, '08');
    model.setFilters({ year: '2000' });
    assert.equal(control(remote(), 'Previous year').props.disabled, true);
    model.setFilters({ year: String(Number(currentReportPeriod().year) + 1) });
    assert.equal(control(remote(), 'Next year').props.disabled, true);

    // Customization applies atomically; cancel, reopening, validation and resets are independent of data/filters.
    const appliedData = JSON.stringify(remote().snapshot);
    control(remote(), 'Customize Report').props.onClick();
    assert.ok(render(remote()).includes('Apply Customization') && render(remote()).includes('Reset Customization'));
    model.editCustomization({ title: 'Discard me' });
    model.cancelCustomization();
    assert.equal(remote().customization.title, 'LifeFlow System Report');
    model.openCustomization();
    assert.equal(remote().customizationDraft.title, 'LifeFlow System Report');
    model.editCustomization({ title: '   ', sections: Object.fromEntries(reportSections.map(([key]) => [key, false])) });
    assert.equal(model.applyCustomization(), false);
    assert.ok(render(remote()).includes('Select at least one report section'));
    model.editCustomization({ title: 'x'.repeat(121), sections: defaultReportCustomization().sections });
    assert.equal(model.applyCustomization(), false);
    model.editCustomization({ title: '<b>Custom Report</b>', description: '<img src=x>\nDescription',
      remarks: '<script>remarks</script>', sections: { ...defaultReportCustomization().sections,
        donors: false, rewards: false, activity: false, blood: false, completed: false, redemptions: false, notes: false } });
    assert.equal(model.applyCustomization(), true);
    html = printable();
    assert.ok(html.includes('&lt;b&gt;Custom Report&lt;/b&gt;') && html.includes('&lt;img src=x&gt;') && html.includes('&lt;script&gt;remarks&lt;/script&gt;'));
    assert.ok(!html.includes('<b>Custom') && !html.includes('<script>remarks'));
    for (const label of ['Total Donors (', 'Points Issued', 'Completed Donations (Recent', 'Reward Redemptions (Recent',
      'System notes remain intact', 'report-print-chart']) assert.ok(!html.includes(label), label);
    assert.ok(html.includes('Donation Summary') && html.includes('Additional Remarks') && html.includes('Generated on:'));
    assert.equal(JSON.stringify(remote().snapshot), appliedData, 'Custom text cannot mutate calculated values or system notes');
    model.openCustomization();
    assert.equal(remote().customizationDraft.title, '<b>Custom Report</b>');
    model.resetCustomization();
    model.cancelCustomization();
    assert.equal(remote().customization.title, '<b>Custom Report</b>', 'Cancel also discards a draft reset');
    model.openCustomization();
    model.resetCustomization();
    const draftFilters = { year: remote().year, bloodType: remote().bloodType, eventId: remote().eventId };
    assert.equal(model.applyCustomization(), true);
    assert.deepEqual({ year: remote().year, bloodType: remote().bloodType, eventId: remote().eventId }, draftFilters);
    assert.deepEqual(remote().customization, defaultReportCustomization());
    model.openCustomization();
    model.editCustomization({ title: 'Keep this title' });
    model.applyCustomization();
    const period = currentReportPeriod();
    reply = fixture(period.year + '-' + period.month);
    await model.resetFilters();
    assert.equal(remote().year, period.year);
    assert.equal(remote().month, period.month);
    assert.equal(remote().bloodType, '');
    assert.equal(remote().eventId, '');
    assert.equal(remote().customization.title, 'Keep this title');
    model.openCustomization();
    model.editCustomization({ title: ' ' });
    model.applyCustomization();
    assert.equal(remote().customization.title, 'LifeFlow System Report', 'Blank titles restore the default');

    status = 503; reply = { message: 'Private server trace' };
    await model.load();
    html = render(remote());
    assert.ok(html.includes('Unable to load System Reports') && html.includes('Try again') && !html.includes('Private server trace'));
    assert.ok(!html.includes('id="monthly-report"') && !html.includes('Owned Grocery'));
    assert.equal(model.print(), false);
    status = 200; reply = fixture(period.year + '-' + period.month, true);
    await model.load();
    html = printable();
    for (const label of ['No matching completed donations', 'No known blood types in matching donations',
      'Week 1: 0', 'Showing 0 of 0 matching completed donations']) assert.ok(html.includes(label), label);
    assert.equal(model.canPrint(), true);

    // Existing role and session enforcement remains in the real authenticated transport.
    for (const denied of [401, 403]) {
      let role = 'super_admin';
      const user = () => ({ id: 1, name: 'Reviewer', email: 'staff@example.test', role, must_change_password: false });
      const session = createAdminSession({ login: async () => ({ token: 'report-token', user: user() }),
        me: async () => ({ user: user() }) }, { readToken: () => null, saveToken() {}, clearToken() {} });
      await session.login({});
      role = 'admin'; status = denied; reply = { message: 'Access denied' };
      const guarded = createSystemReports(session.requestAdmin, undefined, { year: '2026', month: '09' });
      await guarded.load();
      assert.equal(guarded.getSnapshot().snapshot, null);
      assert.equal(guarded.canPrint(), false);
      assert.equal(session.getSnapshot().isAuthenticated, denied === 403);
      assert.equal(session.getSnapshot().isSuperAdmin, false);
      assert.ok(render({ ...guarded.getSnapshot(), model: guarded }).includes(denied === 401 ? 'Session expired' : 'Access not permitted'));
      guarded.dispose();
    }

    const pending = [];
    const race = createSystemReports((operation) => operation('token'),
      { load: () => new Promise((resolve, reject) => pending.push({ resolve, reject })) }, { year: '2026', month: '09' });
    const older = race.load();
    assert.equal(await race.load(), undefined, 'Duplicate pending reads are suppressed');
    race.setFilters({ month: '10' });
    const newer = race.applyFilters();
    pending[1].resolve(fixture('2026-10')); await newer;
    pending[0].reject(new Error('Stale failure')); await older;
    assert.equal(race.getSnapshot().snapshot.period, '2026-10');
    assert.equal(race.getSnapshot().error, '');
    const wrongPeriod = race.load();
    pending[2].resolve(fixture('2026-09')); await wrongPeriod;
    assert.equal(race.canPrint(), false);
    race.setFilters({ bloodType: 'AB' });
    const wrongFilters = race.applyFilters();
    pending[3].resolve(fixture('2026-10')); await wrongFilters;
    assert.equal(race.canPrint(), false, 'A response with wrong blood/event filters cannot be printed');
    const disposed = race.load(); race.dispose();
    const beforeDispose = race.getSnapshot();
    pending[4].resolve(fixture('2026-10')); await disposed;
    assert.equal(race.getSnapshot(), beforeDispose);
    model.dispose();
    console.log('System Reports checks passed: applied AND filters/read-only transport, draft scope and print, independent resets, customization cancel/validation/escaping/selected sections, full totals versus row limits, empty/errors without stale data, role guards and request races.');
  } finally { globalThis.fetch = originalFetch; }
}
