import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';

export async function checkAuditLogs(server) {
  const { createAuditLogs, formatAuditDate, auditModuleLabel, auditActionLabel } = await server.ssrLoadModule('/src/services/auditLogsApi.js');
  const { createAdminSession } = await server.ssrLoadModule('/src/auth/adminSession.js');
  const { AuditLogsView } = await server.ssrLoadModule('/src/pages/AuditLogs.jsx');
  const { AdminSessionContext } = await server.ssrLoadModule('/src/auth/useAdminSession.js');
  const render = (remote) => renderToString(React.createElement(MemoryRouter, null,
    React.createElement(AdminSessionContext.Provider, { value: { role: 'super_admin', isSuperAdmin: true,
      currentAdmin: { name: 'Reviewer' } } }, React.createElement(AuditLogsView, { remote })))).replace(/<!--.*?-->/g, '');
  const longDetails = '<script>Review reason</script>\n' + 'long-donation-review'.repeat(200);
  const rows = Array.from({ length: 20 }, (_, index) => ({ id: 21 - index, actorName: index === 0 ? 'Alice Reviewer' : 'Recorded Admin',
    actorRole: 'admin', action: index === 0 ? 'verification_needs_revision' : 'reward_updated',
    module: index === 0 ? 'verification' : 'rewards', target: `Donation Participation #${21 - index}`,
    details: index === 0 ? longDetails : null, createdAt: '2026-10-04T01:30:00.000000Z' }));
  rows[1] = { ...rows[1], actorName: 'Unknown User', actorRole: null, createdAt: null, target: null };
  rows[2] = { ...rows[2], module: 'future_module', action: 'future_action' };
  const first = { data: rows, modules: ['admin_accounts', 'future_module', 'rewards', 'verification'],
    pagination: { currentPage: 1, lastPage: 2, perPage: 20, total: 21 } };
  const second = { ...first, data: [{ id: 1, actorName: 'System', actorRole: 'admin', action: 'admin_purged', module: 'admin_accounts',
    target: 'User #12', details: 'Initiator: Scheduler', createdAt: '2026-09-30T16:00:00Z' }],
    pagination: { currentPage: 2, lastPage: 2, perPage: 20, total: 21 } };
  const filtered = { ...first, data: [rows[0]], pagination: { currentPage: 1, lastPage: 1, perPage: 20, total: 1 } };
  const originalFetch = globalThis.fetch;
  let reply = first;
  let status = 200;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    const path = new URL(url);
    assert.equal(path.pathname, '/api/admin/audit-logs');
    assert.equal(options.method, 'GET');
    assert.equal(options.headers.Authorization, 'Bearer audit-token');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.body, undefined);
    calls.push(path);
    return Response.json(reply, { status });
  };
  try {
    const source = readFileSync('src/pages/AuditLogs.jsx', 'utf8');
    assert.ok(!source.includes('mockAuditLogs') && !source.includes('data/adminManagement'));
    let prints = 0;
    const model = createAuditLogs((operation) => operation('audit-token'), undefined, () => { prints++; });
    const remote = () => ({ ...model.getSnapshot(), model });
    const descendants = (node) => React.isValidElement(node)
      ? [node, ...React.Children.toArray(node.props.children).flatMap(descendants)] : [];
    const printButton = () => descendants(AuditLogsView({ remote: remote() }))
      .find(node => node.type === 'button' && React.Children.toArray(node.props.children).includes('Print / Save Logs'));
    assert.equal(model.canPrint(), false);
    assert.equal(printButton().props.disabled, true);
    assert.equal(model.print(), false);
    assert.equal(prints, 0);
    let html = render(remote());
    assert.ok(html.includes('Loading page') && !html.includes('Alice Reviewer') && !html.includes('No audit logs found'));
    await model.load();
    assert.equal(calls.at(-1).searchParams.get('page'), '1');
    assert.deepEqual(model.getSnapshot().data, first.data);
    assert.equal(model.canPrint(), true);
    assert.equal(printButton().props.disabled, false);
    const requestsBeforePrint = calls.length;
    printButton().props.onClick();
    assert.equal(prints, 1, 'The actual button opens the injected browser print dialog');
    assert.equal(calls.length, requestsBeforePrint, 'Printing performs no additional API requests or mutations');
    html = render(remote());
    for (const label of ['Audit Logs', 'Search activity', 'All modules', 'All Months', 'September', 'Date &amp; Time', 'Admin', 'Action',
      'Module', 'Target / Details', 'Alice Reviewer', 'Verification needs revision', 'Unknown User', 'Unknown role', 'Unknown date',
      'Admin Management', 'Future module', 'Future action', 'Philippine time', '20 of 21 records', 'Page 1 of 2', 'Previous', 'Next']) assert.ok(html.includes(label), label);
    assert.ok(html.includes('value="admin_accounts"'), 'Module options include values outside the loaded page');
    assert.ok(html.includes('&lt;script&gt;Review reason&lt;/script&gt;') && !html.includes('<script>Review reason'));
    assert.ok(html.includes('long-donation-review'.repeat(200)), 'Long details are not truncated or replaced');
    assert.ok(html.includes('[overflow-wrap:anywhere]') && html.includes('overflow-x-auto') && html.includes('min-w-[800px]'));
    assert.ok(html.includes('LifeFlow Audit Logs') && html.includes('Print / Save Logs'));
    assert.ok(html.includes('Print the current filtered page or save it as PDF.'));
    assert.ok(html.includes('Current page 1 of 2 — 20 of 21 matching records. Other pages are not included.'));
    assert.ok(html.includes('Search: All activity | Module: All modules | Month: All Months'));
    const css = readFileSync('src/index.css', 'utf8');
    const printCss = css.slice(css.indexOf('@media print'));
    for (const rule of ['.audit-print-hidden { display: none !important;', '.audit-print-heading { display: block !important;',
      '.audit-logs-page table { width: 100%; min-width: 0; table-layout: fixed;', 'thead { display: table-header-group;',
      '.audit-logs-page tr { break-inside: auto; page-break-inside: auto;', '.audit-print-status { display: block !important;']) {
      assert.ok(printCss.includes(rule), rule);
    }
    assert.ok(printCss.includes('.audit-logs-page.audit-print-unavailable .audit-log-records'), 'Browser Ctrl+P cannot print stale rows while a selected page is unavailable');
    const table = html.match(/<table\b[\s\S]*?<\/table>/)[0];
    assert.equal((table.match(/<th /g) ?? []).length, 5);
    assert.ok(!table.includes('<button') && !table.includes('<a ') && !table.includes('Delete') && !table.includes('Edit'));
    assert.ok(html.includes('<button type="button" disabled=""'), 'Previous is disabled on the first page');
    assert.ok(html.indexOf('Donation Participation #21') < html.indexOf('Donation Participation #19'), 'Backend newest-first order is preserved');
    assert.equal(auditModuleLabel('admin_accounts'), 'Admin Management');
    assert.equal(auditModuleLabel('constructor'), 'Constructor', 'Unknown historical modules cannot return object prototype properties');
    assert.equal(auditActionLabel('verification_approved'), 'Verification approved');
    const localTime = formatAuditDate('2026-10-04T01:30:00Z');
    assert.ok(localTime.includes('Oct') && localTime.includes('4') && localTime.includes('9:30'));
    const boundary = formatAuditDate('2026-09-30T16:00:00Z');
    assert.ok(boundary.includes('Oct') && boundary.includes('1'), 'UTC month boundary formats as October in Manila');
    assert.equal(formatAuditDate(null), 'Unknown date');
    assert.equal(formatAuditDate('invalid'), 'Unknown date');

    let count = calls.length;
    await model.setPage(0);
    await model.setPage(3);
    assert.equal(calls.length, count, 'Invalid page changes do not request data');
    reply = second;
    const next = model.setPage(2);
    assert.equal(model.canPrint(), false);
    assert.equal(model.print(), false);
    assert.equal(printButton().props.disabled, true);
    assert.equal(prints, 1, 'A loading page cannot open the print dialog with cached rows');
    assert.ok(!render(remote()).includes('Loading page') && render(remote()).includes('Alice Reviewer'), 'Keep previous audit page during refresh');
    await model.setPage(2);
    assert.equal(calls.length, count + 1, 'Pending pagination cannot be double-submitted');
    await next;
    assert.equal(calls.at(-1).searchParams.get('page'), '2');
    html = render(remote());
    assert.ok(html.includes('System') && html.includes('User #12') && html.includes('Initiator: Scheduler') && html.includes('Page 2 of 2'));
    assert.ok(!html.includes('Alice Reviewer'));
    assert.ok(html.includes('Current page 2 of 2 — 1 of 21 matching records. Other pages are not included.'));
    assert.equal(model.canPrint(), true);
    assert.ok(html.match(/<button[^>]*disabled=""[^>]*>Next<\/button>/));

    reply = filtered;
    await model.setFilters({ search: 'Alice & review' });
    assert.equal(calls.at(-1).searchParams.get('search'), 'Alice & review');
    assert.equal(calls.at(-1).searchParams.get('page'), '1');
    assert.equal(model.getSnapshot().page, 1, 'Filter changes reset pagination');
    await model.setFilters({ module: 'verification' });
    await model.setFilters({ month: '09' });
    assert.equal(calls.at(-1).searchParams.get('module'), 'verification');
    assert.equal(calls.at(-1).searchParams.get('month'), '09');
    assert.equal(calls.at(-1).searchParams.get('search'), 'Alice & review');
    assert.equal(calls.at(-1).searchParams.get('page'), '1');
    html = render(remote());
    assert.ok(html.includes('Alice Reviewer') && !html.includes('Recorded Admin') && html.includes('1 of 1 records'));
    assert.ok(html.includes('value="09" selected=""') && !html.includes('type="month"'));
    assert.ok(html.includes('Search: Alice &amp; review | Module: Verification | Month: September (all years)'));
    assert.ok(html.includes('Current page 1 of 1 — 1 of 1 matching records. Other pages are not included.'));
    assert.equal(model.canPrint(), true);
    reply = { ...first, data: [], pagination: { currentPage: 1, lastPage: 1, perPage: 20, total: 0 } };
    await model.load();
    assert.ok(render(remote()).includes('No audit logs match the selected filters'));
    assert.equal(model.canPrint(), true, 'An empty, successfully loaded filtered page can be printed accurately');
    await model.setFilters({ search: '', module: '', month: '' });
    assert.ok(render(remote()).includes('No audit logs found') && !render(remote()).includes('No audit logs match'));
    assert.equal(calls.at(-1).searchParams.has('search'), false);
    assert.equal(calls.at(-1).searchParams.has('module'), false);
    assert.equal(calls.at(-1).searchParams.has('month'), false);

    status = 503; reply = { message: 'Private trace' };
    await model.load();
    html = render(remote());
    assert.ok(html.includes('Something went wrong on our side') && html.includes('Try again'));
    assert.ok(!html.includes('Private trace') && !html.includes('No audit logs found'));
    assert.equal(model.canPrint(), false);
    assert.equal(model.print(), false);
    status = 200; reply = first;
    await model.load();
    assert.equal(model.getSnapshot().error, '');
    assert.ok(render(remote()).includes('Alice Reviewer'));
    assert.equal(model.canPrint(), true, 'Retry restores printing only after successful loading');
    model.dispose();
    assert.equal(model.canPrint(), false);
    assert.equal(model.print(), false, 'A disposed page cannot trigger printing');

    // An expired token logs out; a 403 refreshes the role used by the existing route guard.
    for (const denied of [401, 403]) {
      let role = 'super_admin';
      const user = () => ({ id: 1, name: 'Reviewer', email: 'staff@example.test', role, must_change_password: false });
      const session = createAdminSession({ login: async () => ({ token: 'audit-token', user: user() }),
        me: async () => ({ user: user() }) }, { readToken: () => null, saveToken() {}, clearToken() {} });
      await session.login({});
      role = 'admin';
      status = denied; reply = { message: 'Access denied' };
      const guarded = createAuditLogs(session.requestAdmin);
      await guarded.load();
      assert.equal(guarded.getSnapshot().data.length, 0);
      assert.equal(guarded.getSnapshot().loading, false);
      assert.equal(session.getSnapshot().isAuthenticated, denied === 403);
      assert.equal(session.getSnapshot().isSuperAdmin, false);
      assert.equal(guarded.canPrint(), false, 'Expired or forbidden sessions cannot print');
      guarded.dispose();
    }

    const pending = [];
    const race = createAuditLogs((operation) => operation('token'), { list: () => new Promise((resolve, reject) => pending.push({ resolve, reject })) });
    const old = race.load();
    const latest = race.setFilters({ month: '10' });
    pending[1].resolve(first);
    await latest;
    pending[0].reject(new Error('Stale error'));
    await old;
    assert.equal(race.getSnapshot().month, '10');
    assert.equal(race.getSnapshot().error, '');
    assert.equal(race.getSnapshot().data, first.data);
    assert.equal(race.canPrint(), true, 'Stale responses cannot revoke the latest printable result');
    const disposed = race.load();
    race.dispose();
    pending[2].resolve(second);
    await disposed;
    assert.equal(race.getSnapshot().data, first.data);
    assert.equal(race.canPrint(), false);
    console.log('Audit Logs checks passed: guarded browser Print / Save for the current filtered page, print headings/filter/page scope, long-detail print rules, authenticated read-only transport, pagination, Manila dates, escaping, loading/retry/empty, role guards and stale/disposed responses.');
  } finally { globalThis.fetch = originalFetch; }
}
