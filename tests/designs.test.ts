import { describe, it, expect } from 'vitest';
import { sanitizeEmailHtml, htmlToText, forBuilder } from '../lib/designs/html';
import { checkEmail } from '../lib/designs/spamcheck';
import { sequenceInput, readinessProblems } from '../lib/sequences/rules';

describe('sanitizing customer HTML', () => {
  it('removes scripts, frames, forms, event handlers and javascript: links', () => {
    const out = sanitizeEmailHtml('<p onclick="x()">Hi</p><script>alert(1)</script><iframe src="//e"></iframe><form action="/x"><input></form><a href="javascript:alert(1)">x</a><a href=" JavaScript:alert(2) ">y</a><img src=x onerror=alert(3)>');
    expect(out).not.toMatch(/script|iframe|onclick|onerror|javascript|<form/i);
    expect(out).toContain('<p>Hi</p>');
    expect(out).toContain('href="#"');
  });
  it('leaves normal email HTML alone', () => {
    const html = '<table><tr><td style="color:#333"><a href="https://firstword.io">Book</a> {{contact.firstname}}</td></tr></table>';
    expect(sanitizeEmailHtml(html)).toBe(html);
  });
});

describe('plain-text version', () => {
  it('keeps links, line breaks and lists, and decodes entities', () => {
    const t = htmlToText('<html><head><style>p{}</style></head><body><h1>Hi&nbsp;there</h1><p>Fish &amp; chips<br>today</p><ul><li>One</li><li>Two</li></ul><a href="https://x.io/b">Book now</a> <a href="https://x.io">https://x.io</a></body></html>');
    expect(t).toBe('Hi there\n\nFish & chips\ntoday\n\n• One\n• Two\n\nBook now (https://x.io/b) https://x.io');
  });
});

describe('importing a full HTML document', () => {
  it('keeps styles and the body, drops the head', () => {
    const b = forBuilder('<!doctype html><html><head><title>T</title><style>.a{color:red}</style></head><body class="x"><p class="a">Hi</p></body></html>');
    expect(b).toContain('<style>.a{color:red}</style>');
    expect(b).toContain('<p class="a">Hi</p>');
    expect(b).not.toMatch(/<title|<head|<body/);
  });
});

describe('spam check', () => {
  const good = '<p>Hi {{contact.firstname}}, thanks for your interest in our plumbing services. We put together a short guide on keeping your pipes healthy through winter, with three simple checks you can do yourself this weekend.</p><a href="https://harbor.example/guide">Read the guide</a>';
  it('scores a clean email 100', () => expect(checkEmail({ subject: 'Your winter pipe guide', html: good })).toEqual({ score: 100, findings: [] }));
  it('flags the things filters weigh', () => {
    const r = checkEmail({
      subject: 'RE: ACT NOW!!!',
      html: '<img src="a.png"><a href="https://bit.ly/x">https://mybank.com</a> {{first name}}',
    });
    const text = r.findings.map(f => f.message).join(' | ');
    expect(text).toMatch(/mostly images/);
    expect(text).toMatch(/no description/);
    expect(text).toMatch(/bit\.ly/);
    expect(text).toMatch(/shows mybank\.com but goes to bit\.ly/);
    expect(text).toMatch(/"Re:"/);
    expect(text).toMatch(/\{\{first name\}\} isn’t a field/);
    expect(r.score).toBeLessThan(40);
    expect(r.findings[0]!.level).toBe('high');
  });
  it('warns when Gmail would cut the email off', () => {
    expect(checkEmail({ subject: 'Hi', html: `<p>${'x'.repeat(110_000)}</p>` }).findings[0]!.message).toMatch(/Gmail cuts off/);
  });
});

describe('marketing steps', () => {
  const seq = (step: Record<string, unknown>) => sequenceInput.parse({
    version: 1, name: 'S', status: 'draft', folderId: null, senderRule: 'deal_owner', fixedSenderId: null, sendStartMins: null, sendEndMins: null,
    sendDays: null, maxEnrollPerDay: null, maxSendsPerDay: null, stopOnReply: true, triggers: [], steps: [{ channel: 'email', delayMinutes: 0, ...step }],
  });
  it('needs a design and a subject, but no message', () => {
    expect(readinessProblems(seq({ format: 'design', subject: '', body: '' }))).toEqual(['Step 1 needs a subject.', 'Step 1 needs a design. Choose one or create a new one.']);
    expect(readinessProblems(seq({ format: 'design', subject: 'News', body: '', designId: 'd1' }))).toEqual([]);
  });
  it('plain emails still need a message', () => {
    expect(readinessProblems(seq({ subject: 'Hi', body: '' }))).toEqual(['Step 1 needs a message.']);
  });
});
