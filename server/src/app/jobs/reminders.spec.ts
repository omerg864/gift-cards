import { reminderFor } from './reminders.service';

const now = new Date('2027-01-31T10:00:00Z');
const due = (expiry: unknown, sent: object = {}) =>
  reminderFor({ expiry, ...sent }, now)?.months;

it.each([
  ['today', '2027-01-31', 1],
  ['in two weeks', '2027-02-14', 1],
  ['at the end of a shorter month', '2027-02-28', 1],
  ['after it', '2027-03-01', 2],
  ['in two months', '2027-03-31', 2],
  ['later', '2027-04-01', undefined],
  ['yesterday', '2027-01-30', undefined],
])('finds a card that expires %s', (_, expiry, months) => {
  expect(due(expiry)).toBe(months);
});

it('reads every way in which a date was saved', () => {
  const date = new Date('2027-02-14T00:00:00Z');
  for (const expiry of [date, date.toISOString(), '2027-02-14', String(date)])
    expect(due(expiry)).toBe(1);
  for (const expiry of ['', 'soon', null, undefined])
    expect(due(expiry)).toBeUndefined();
});

it('sends each reminder once', () => {
  expect(due('2027-02-14', { notified1Month: true })).toBeUndefined();
  expect(due('2027-03-14', { notified2Month: true })).toBeUndefined();
  expect(due('2027-02-14', { notified2Month: true })).toBe(1);
});
