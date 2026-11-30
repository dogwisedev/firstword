import { describe, it, expect } from 'vitest';
import { isAutomatic, messageIdsIn, parseHeaders } from '../lib/integrations/smtp/imap';

describe('Reading reply headers', () => {
  it('finds the message IDs a reply points to, across folded lines', () => {
    const h = parseHeaders('In-Reply-To: <a1@ortizhomes.es>\r\nReferences: <x@y.z>\r\n <a1@ortizhomes.es>\r\nSubject: Re: presupuesto');
    expect(messageIdsIn(h['in-reply-to'])).toEqual(['<a1@ortizhomes.es>']);
    expect(messageIdsIn(h['references'])).toEqual(['<x@y.z>', '<a1@ortizhomes.es>']);
  });
  it('treats out-of-office, auto-replies and bounces as automatic, in several languages', () => {
    expect(isAutomatic({ 'auto-submitted': 'auto-replied' }, 'Re: hello', 'a@b.c')).toBe(true);
    expect(isAutomatic({ 'x-autoreply': 'yes' }, 'Re: hello', 'a@b.c')).toBe(true);
    expect(isAutomatic({ precedence: 'auto_reply' }, 'Re: hello', 'a@b.c')).toBe(true);
    for (const s of ['Respuesta automática: presupuesto', 'Out of Office: back Monday', 'Automatic reply: Re: quote', 'Réponse automatique']) expect(isAutomatic({}, s, 'a@b.c'), s).toBe(true);
    expect(isAutomatic({}, 'Delivery failure', 'MAILER-DAEMON@mx.example.com')).toBe(true);
  });
  it('counts a person’s real reply', () => {
    expect(isAutomatic({ 'auto-submitted': 'no' }, 'Re: Su presupuesto', 'lucia@cliente.test')).toBe(false);
    expect(isAutomatic({}, 'Re: Su presupuesto, sí el jueves', 'lucia@cliente.test')).toBe(false);
  });
});
