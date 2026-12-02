'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  normalizeZoneKey,
  normalizeSheetId,
  matchesZone,
  normalizeDateInput,
  normalizeMultiline,
  buildZoneNameIndex,
  resolveZoneForCaller,
  listZoneCaptains,
  buildRowValues,
  mapEventRow,
  sortEvents,
  EVENT_HEADERS,
  EVENT_FIELD_ALIASES,
  ISSUE_HEADERS,
  ISSUE_FIELD_ALIASES
} = require('../zone-notebook/routes');

const extractId = (url) => {
  const match = String(url || '').match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : '';
};
const sheetUrl = (id) => `https://docs.google.com/spreadsheets/d/${id}/edit`;

test('normalizeZoneKey: "Zone 12", "zone-12" and "12" compare equal', () => {
  assert.equal(normalizeZoneKey('Zone 12'), '12');
  assert.equal(normalizeZoneKey('zone-12'), '12');
  assert.equal(normalizeZoneKey('12'), '12');
  assert.equal(normalizeZoneKey('Zone 3A'), '3a');
  assert.notEqual(normalizeZoneKey('Zone 1'), normalizeZoneKey('Zone 11'));
});

test('normalizeDateInput: accepts ISO and US dates, rejects junk', () => {
  assert.equal(normalizeDateInput('2026-03-04'), '2026-03-04');
  assert.equal(normalizeDateInput('3/4/2026'), '2026-03-04');
  assert.equal(normalizeDateInput('3/4/26'), '2026-03-04');
  assert.equal(normalizeDateInput(''), '');
  assert.equal(normalizeDateInput('2026-02-30'), null);
  assert.equal(normalizeDateInput('sometime in spring'), null);
});

test('normalizeDateInput: accepts month, season, and year-only dates', () => {
  assert.equal(normalizeDateInput('2024-8'), '2024-08');
  assert.equal(normalizeDateInput('August 2024'), '2024-08');
  assert.equal(normalizeDateInput('Sept 2024'), '2024-09');
  assert.equal(normalizeDateInput('spring 2026'), 'Spring 2026');
  assert.equal(normalizeDateInput('Autumn 2025'), 'Fall 2025');
  assert.equal(normalizeDateInput('2024'), '2024');
  assert.equal(normalizeDateInput('2024-13'), null);
  assert.equal(normalizeDateInput('Ju 2024'), null);
  assert.equal(normalizeDateInput('0024'), null);
});

test('normalizeMultiline: trims and collapses runs of blank lines', () => {
  assert.equal(normalizeMultiline('  a  \r\n\r\n\r\n\r\nb  '), 'a\n\nb');
});

test('buildZoneNameIndex: captain rows win, admins ignored, majority spelling wins', () => {
  const usersMap = {
    'a@x.com': [{ url: sheetUrl('S1'), name: 'Zone 12', role: 'captain' }],
    'b@x.com': [{ url: sheetUrl('S1'), name: 'Zone 12', role: 'captain' }],
    'c@x.com': [{ url: sheetUrl('S1'), name: 'zone 12 ', role: 'captain' }],
    'admin@x.com': [{ url: sheetUrl('S1'), name: 'Admin Label', role: 'admin' }, { url: sheetUrl('S2'), name: 'Zone 4', role: 'admin' }]
  };
  const index = buildZoneNameIndex(usersMap, extractId);
  assert.equal(index.get('S1'), 'Zone 12');
  assert.equal(index.has('S2'), false);
});

test('resolveZoneForCaller: captains only reach their own zone; admins reach any', () => {
  const zoneIndex = new Map([['S1', 'Zone 12'], ['S2', 'Zone 4']]);
  const captainRows = [{ url: sheetUrl('S1'), name: 'Zone 12', role: 'captain' }];
  assert.equal(resolveZoneForCaller({ rows: captainRows, isAdmin: false, sheetId: 'S1', zoneIndex, extractId }), 'Zone 12');
  assert.equal(resolveZoneForCaller({ rows: captainRows, isAdmin: false, sheetId: 'S2', zoneIndex, extractId }), '');
  assert.equal(resolveZoneForCaller({ rows: captainRows, isAdmin: false, sheetId: '', zoneIndex, extractId }), '');
  assert.equal(resolveZoneForCaller({ rows: [{ role: 'admin' }], isAdmin: true, sheetId: 'S2', zoneIndex, extractId }), 'Zone 4');
  assert.equal(resolveZoneForCaller({ rows: [{ role: 'admin' }], isAdmin: true, sheetId: 'UNKNOWN', zoneIndex, extractId }), '');
});

test('listZoneCaptains: zone captains only, directory names preferred, caller last, no admins', () => {
  const usersMap = {
    'me@x.com': [{ url: sheetUrl('S1'), name: 'Zone 12', captainName: 'Me Access', role: 'captain' }],
    'zed@x.com': [{ url: sheetUrl('S1'), name: 'Zone 12', captainName: 'Zed Access', role: 'captain' }],
    'amy@x.com': [{ url: sheetUrl('S1'), name: 'Zone 12', captainName: '', role: 'captain' }],
    'other@x.com': [{ url: sheetUrl('S2'), name: 'Zone 4', captainName: 'Other Zone', role: 'captain' }],
    'admin@x.com': [{ url: sheetUrl('S1'), name: 'Zone 12', captainName: 'Admin', role: 'admin' }]
  };
  const namesByEmail = new Map([['zed@x.com', 'Zed Directory']]);
  const captains = listZoneCaptains({ usersMap, sheetId: 'S1', callerEmail: 'ME@x.com', namesByEmail, extractId });
  assert.deepEqual(captains, [
    { name: 'Amy', isYou: false },
    { name: 'Zed Directory', isYou: false },
    { name: 'Me Access', isYou: true }
  ]);
});

test('buildRowValues: writes by header name and keeps extra columns', () => {
  const headers = ['Zone', 'Issues', 'Owner Notes', 'Last Updated By', 'Last Updated On'];
  const existing = ['Zone 12', 'old', 'keep me', 'a@x.com', '2026-01-01'];
  const values = buildRowValues(headers, existing, {
    zone: 'Zone 12',
    issues: 'new',
    lastUpdatedBy: 'b@x.com',
    lastUpdatedOn: '2026-02-02'
  }, ISSUE_FIELD_ALIASES);
  assert.deepEqual(values, ['Zone 12', 'new', 'keep me', 'b@x.com', '2026-02-02']);
  assert.equal(ISSUE_HEADERS.length, 5);
});

test('mapEventRow: reads the default Events headers and normalizes sheet-formatted dates', () => {
  const row = ['evt_1', 'Zone 12', 'Block party', '3/14/2026', 'Bring chairs', 'a@x.com', '2026-03-01T00:00:00Z', '', ''];
  const item = mapEventRow(EVENT_HEADERS, row, 2);
  assert.equal(item.id, 'evt_1');
  assert.equal(item.date, '2026-03-14');
  assert.equal(item.notes, 'Bring chairs');
  assert.equal(item.rowNumber, 2);
  const roundTrip = buildRowValues(EVENT_HEADERS, row, { event: 'Block party (moved)' }, EVENT_FIELD_ALIASES);
  assert.equal(roundTrip[2], 'Block party (moved)');
  assert.equal(roundTrip[0], 'evt_1');
});

test('sortEvents: newest dated events first, undated last', () => {
  const sorted = sortEvents([
    { event: 'Undated', date: '', addedOn: '2026-05-01' },
    { event: 'Older', date: '2025-06-01', addedOn: '2025-06-02' },
    { event: 'Newer', date: '2026-02-01', addedOn: '2026-02-02' }
  ]);
  assert.deepEqual(sorted.map((e) => e.event), ['Newer', 'Older', 'Undated']);
});

test('sortEvents: approximate dates sort by period start, after exact dates in the same period', () => {
  const sorted = sortEvents([
    { event: 'Year 2024', date: '2024' },
    { event: 'Aug 2024', date: '2024-08' },
    { event: 'Aug 1 2024', date: '2024-08-01' },
    { event: 'Spring 2026', date: 'Spring 2026' },
    { event: 'May 2026', date: '2026-05-10' },
    { event: 'Undated', date: '' }
  ]);
  assert.deepEqual(sorted.map((e) => e.event), ['May 2026', 'Spring 2026', 'Aug 1 2024', 'Aug 2024', 'Year 2024', 'Undated']);
});

test('normalizeSheetId: trims, extracts from a URL, preserves case, leaves bare ids', () => {
  assert.equal(normalizeSheetId('  S1_aB-cD  '), 'S1_aB-cD');
  assert.equal(normalizeSheetId('https://docs.google.com/spreadsheets/d/S1_aB-cD/edit#gid=0'), 'S1_aB-cD');
  assert.equal(normalizeSheetId(''), '');
  assert.equal(normalizeSheetId(null), '');
});

test('matchesZone: Sheet ID wins; a rename keeps the match; zone name is the fallback', () => {
  // Backfilled row + target: match by sheet id even when the zone name drifted.
  assert.equal(matchesZone({ sheetId: 'S1', zone: 'Zone 12' }, { sheetId: 'S1', zone: 'Zone 12 (renamed)' }), true);
  // Same zone name but different sheet id: not the same zone.
  assert.equal(matchesZone({ sheetId: 'S2', zone: 'Zone 12' }, { sheetId: 'S1', zone: 'Zone 12' }), false);
  // Row not yet backfilled (no sheet id): fall back to the zone name.
  assert.equal(matchesZone({ sheetId: '', zone: 'zone-12' }, { sheetId: 'S1', zone: 'Zone 12' }), true);
  assert.equal(matchesZone({ sheetId: '', zone: 'Zone 4' }, { sheetId: 'S1', zone: 'Zone 12' }), false);
  // Target without a sheet id also falls back to the name.
  assert.equal(matchesZone({ sheetId: 'S1', zone: 'Zone 12' }, { sheetId: '', zone: 'Zone 12' }), true);
});

test('headers: both tabs carry a Sheet ID column appended last', () => {
  assert.equal(EVENT_HEADERS[EVENT_HEADERS.length - 1], 'Sheet ID');
  assert.equal(ISSUE_HEADERS[ISSUE_HEADERS.length - 1], 'Sheet ID');
  // Existing columns keep their leading positions so admins' reading is undisturbed.
  assert.equal(EVENT_HEADERS[0], 'ID');
  assert.equal(EVENT_HEADERS[1], 'Zone');
});

test('mapEventRow + buildRowValues: round-trip the Sheet ID by header name', () => {
  const row = ['evt_1', 'Zone 12', 'Block party', '2026-03-14', 'notes', 'a@x.com', '2026-03-01', '', '', 'SHEET_123'];
  const item = mapEventRow(EVENT_HEADERS, row, 2);
  assert.equal(item.sheetId, 'SHEET_123');
  assert.equal(item.zone, 'Zone 12');

  // A legacy row with no Sheet ID cell reads as blank, and a write backfills it.
  const legacy = ['evt_2', 'Zone 12', 'Picnic', '2026-04-01', '', 'a@x.com', '2026-03-01', '', ''];
  assert.equal(mapEventRow(EVENT_HEADERS, legacy, 3).sheetId, '');
  const filled = buildRowValues(EVENT_HEADERS, legacy, { sheetId: 'SHEET_123', zone: 'Zone 12 (new name)' }, EVENT_FIELD_ALIASES);
  assert.equal(filled[EVENT_HEADERS.length - 1], 'SHEET_123');
  assert.equal(filled[1], 'Zone 12 (new name)');
  assert.equal(filled[0], 'evt_2'); // untouched
});
