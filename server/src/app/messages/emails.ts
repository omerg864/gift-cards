import { ReminderMonths } from '@omerg864/bifrost';

export type Email = { to: string; subject: string; text: string; html: string };

const escape = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) => `&#${character.charCodeAt(0).toString()};`,
  );

/** The same lines as text and as HTML. What is in them is shown as it is, and never read as HTML. */
function email(to: string, subject: string, lines: string[]): Email {
  const paragraphs = lines
    .map((line) => `<p style="margin:0 0 16px">${escape(line)}</p>`)
    .join('');
  return {
    to,
    subject,
    text: lines.join('\n\n'),
    html: `<div style="max-width:560px;margin:0 auto;padding:24px;font:16px/1.5 Arial,sans-serif;color:#1a1a1a"><h1 style="font-size:22px;margin:0 0 16px">${escape(subject)}</h1>${paragraphs}</div>`,
  };
}

/** One line, so that it fits in a subject. */
const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim();

const WITHIN = {
  [ReminderMonths.One]: 'in less than a month',
  [ReminderMonths.Two]: 'in less than two months',
} as const;

export function expiryReminder(
  to: string,
  card: { name: string; expires: Date },
  months: ReminderMonths,
  website: string,
): Email {
  const day = card.expires.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const name = oneLine(card.name);
  return email(to, `Your gift card "${name}" expires ${WITHIN[months]}`, [
    `Your gift card "${name}" expires on ${day}. Use it before then.`,
    `You can turn these reminders off in the settings: ${website}/settings`,
  ]);
}

export function newDevice(to: string, device: string, website: string): Email {
  const time = new Date().toLocaleString('en-GB', {
    dateStyle: 'long',
    timeStyle: 'short',
    timeZone: 'UTC',
  });
  return email(to, 'New login to Gift Cards', [
    `Someone logged in to your account from a new device: ${device}, on ${time} (UTC).`,
    'If this was you, there is nothing to do.',
    `If it was not, change your password and log out the other devices: ${website}/settings`,
  ]);
}
