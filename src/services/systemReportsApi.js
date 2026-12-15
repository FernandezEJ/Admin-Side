import { createReadGate } from './readFeedback';
import { adminRequest } from './adminAuthApi';
import { monthOptions } from '../data/monthOptions';

export const reportMonths = monthOptions.map(({ value, label }) => [value, label]);
export const reportBloodTypes = ['A', 'A+', 'A-', 'B', 'B+', 'B-', 'AB', 'AB+', 'AB-', 'O', 'O+', 'O-'];
export const bloodTypeLabel = (type) => !type ? 'All Blood Types' : ['A', 'B', 'AB', 'O'].includes(type) ? `${type} (${type}+ and ${type}-)` : type;
export const reportSections = [
  ['donors', 'Donor Summary'], ['donations', 'Donation Summary'], ['rewards', 'Rewards Summary'],
  ['activity', 'Donation Activity chart'], ['blood', 'Blood Type Distribution chart'],
  ['completed', 'Completed Donations table'], ['redemptions', 'Reward Redemptions table'], ['notes', 'Monthly Notes'],
];
export const defaultReportCustomization = () => ({ title: 'LifeFlow System Report', description: '', remarks: '',
  sections: Object.fromEntries(reportSections.map(([key]) => [key, true])) });
const copyCustomization = (value) => ({ ...value, sections: { ...value.sections } });
const validCustomization = (value) => value.title.trim() && value.title.length <= 120 && value.description.length <= 1000
  && value.remarks.length <= 2000 && reportSections.some(([key]) => value.sections[key]);

export function currentReportPeriod(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit' }).formatToParts(date);
  return { year: parts.find(({ type }) => type === 'year').value, month: parts.find(({ type }) => type === 'month').value };
}

export function reportPeriodLabel(period) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period ?? '')) return '';
  return `${reportMonths[Number(period.slice(5)) - 1][1]} ${period.slice(0, 4)}`;
}

export const systemReportsApi = {
  load: (token, { year, month, bloodType, eventId }) => adminRequest(`/system-reports?${new URLSearchParams({ year, month,
    ...(bloodType ? { blood_type: bloodType } : {}), ...(eventId ? { event_id: eventId } : {}) })}`, { token }),
};

export function createSystemReports(requestAdmin, api = systemReportsApi, initial = currentReportPeriod(), print = () => window.print()) {
  const readGate = createReadGate();
  const defaults = { ...initial, bloodType: '', eventId: '' };
  let state = { hasLoaded: false, ...defaults, requestedFilters: defaults, events: [], snapshot: null, loading: true,
    errorStatus: undefined, error: '', customization: defaultReportCustomization(), customizationDraft: null, customizationError: '' };
  let version = 0;
  const listeners = new Set();
  const update = (patch) => { state = { ...state, ...patch }; listeners.forEach((notify) => notify()); };
  const canPrint = () => !!state.snapshot && !state.loading && !state.error && validCustomization(state.customization);
  const selectedFilters = () => ({ year: state.year, month: state.month, bloodType: state.bloodType, eventId: state.eventId });
  const model = {
    getSnapshot: () => state,
    subscribe(notify) { listeners.add(notify); return () => listeners.delete(notify); },
    canPrint,
    async load(filters = state.requestedFilters) {
      const ticket = readGate.start(JSON.stringify(filters));
      if (!ticket) return;
      const current = ++version;
      update({ requestedFilters: filters, snapshot: null, loading: true, errorStatus: undefined, error: '' });
      try {
        const snapshot = await requestAdmin((token) => api.load(token, filters));
        if (current !== version) return false;
        if (snapshot.period !== `${filters.year}-${filters.month}`) throw new Error('The report period did not match your selection. Please retry.');
        if ((snapshot.filters?.blood_type ?? '') !== filters.bloodType || (snapshot.filters?.event_id ?? '') !== filters.eventId) {
          throw new Error('The report filters did not match your selection. Please retry.');
        }
        update({ snapshot, events: snapshot.events ?? [], loading: false, hasLoaded: true });
        return true;
      } catch (error) {
        if (current === version) update({ loading: false, errorStatus: error.status, error: error.message || 'Unable to load this report. Please retry.' });
        return false;
      }
      finally { readGate.finish(ticket); }
    },
    setFilters(filters) {
      update(filters);
    },
    applyFilters() { return model.load(selectedFilters()); },
    resetFilters() {
      const filters = { ...currentReportPeriod(), bloodType: '', eventId: '' };
      update(filters);
      return model.load(filters);
    },
    openCustomization() { update({ customizationDraft: copyCustomization(state.customization), customizationError: '' }); },
    editCustomization(patch) { update({ customizationDraft: { ...state.customizationDraft, ...patch }, customizationError: '' }); },
    cancelCustomization() { update({ customizationDraft: null, customizationError: '' }); },
    resetCustomization() { update({ customizationDraft: defaultReportCustomization(), customizationError: '' }); },
    applyCustomization() {
      const value = state.customizationDraft;
      if (!value) return false;
      const next = { ...value, title: value.title.trim() || defaultReportCustomization().title };
      if (!validCustomization(next)) {
        update({ customizationError: 'Select at least one report section and keep text within the displayed limits.' });
        return false;
      }
      update({ customization: copyCustomization(next), customizationDraft: null, customizationError: '' });
      return true;
    },
    print() {
      if (!canPrint()) return false;
      print();
      return true;
    },
    dispose() { readGate.clear(); version++; },
  };
  return model;
}
