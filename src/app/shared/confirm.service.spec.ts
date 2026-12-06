import { TestBed } from '@angular/core/testing';

import { ConfirmService } from './confirm.service';
import { SecurityKeyService } from './security-key.service';

describe('ConfirmService', () => {
  let confirm: ConfirmService;
  let keys: SecurityKeyService;
  let calls: string[];

  const ask = (extra: Partial<Parameters<ConfirmService['confirm']>[0]> = {}) =>
    confirm.confirm({
      message: 'Sure?',
      accept: v => calls.push(`accept:${v ?? ''}`),
      reject: () => calls.push('reject'),
      ...extra,
    });

  beforeEach(() => {
    TestBed.configureTestingModule({});
    confirm = TestBed.inject(ConfirmService);
    keys = TestBed.inject(SecurityKeyService);
    calls = [];
  });

  it('holds the request until it is answered, then clears it', () => {
    ask();
    expect(confirm.request()?.message).toBe('Sure?');
    confirm.resolve(true);
    expect(confirm.request()).toBeNull();
    expect(calls).toEqual(['accept:']);
  });

  it('Cancel runs reject, not accept', () => {
    ask();
    confirm.resolve(false);
    expect(calls).toEqual(['reject']);
    expect(confirm.request()).toBeNull();
  });

  it('Cancel without a reject callback just closes', () => {
    confirm.confirm({ message: 'Sure?', accept: () => calls.push('accept') });
    confirm.resolve(false);
    expect(calls).toEqual([]);
    expect(confirm.request()).toBeNull();
  });

  it('answering with nothing pending does nothing, and a second answer does not run the callbacks again', () => {
    confirm.resolve(true);
    ask();
    confirm.resolve(true);
    confirm.resolve(true);
    confirm.resolve(false);
    expect(calls).toEqual(['accept:']);
  });

  it('passes the typed text to accept and starts the next request with an empty box', () => {
    ask({ textInput: { label: 'Reason' } });
    confirm.inputValue.set('Wrong heat number');
    confirm.resolve(true);
    expect(calls).toEqual(['accept:Wrong heat number']);
    expect(confirm.inputValue()).toBe('');

    confirm.inputValue.set('left over');
    ask({ textInput: { label: 'Reason' } });
    expect(confirm.inputValue()).toBe('');
  });

  it('Cancel clears the typed text too', () => {
    ask({ textInput: { label: 'Reason' } });
    confirm.inputValue.set('half typed');
    confirm.resolve(false);
    expect(confirm.inputValue()).toBe('');
    expect(calls).toEqual(['reject']);
  });

  it('confirmDelete names the row and labels the button Delete', () => {
    confirm.confirmDelete('PT - PO', () => calls.push('deleted'));
    expect(confirm.request()).toEqual(jasmine.objectContaining({ header: 'Delete', message: 'Delete PT - PO?', acceptLabel: 'Delete' }));
    confirm.resolve(true);
    expect(calls).toEqual(['deleted']);
  });

  describe('sign-off with the security key step', () => {
    it('accept waits for the key: verified runs accept', () => {
      ask({ securityKey: true });
      confirm.resolve(true);
      expect(calls).toEqual([]);
      expect(confirm.request()).toBeNull();
      expect(keys.request()).not.toBeNull();
      keys.resolve(true);
      expect(calls).toEqual(['accept:']);
      expect(keys.request()).toBeNull();
    });

    it('cancelling the key runs reject', () => {
      ask({ securityKey: true });
      confirm.resolve(true);
      keys.resolve(false);
      expect(calls).toEqual(['reject']);
    });

    it('Cancel on the attestation never asks for the key', () => {
      ask({ securityKey: true });
      confirm.resolve(false);
      expect(keys.request()).toBeNull();
      expect(calls).toEqual(['reject']);
    });
  });

  it('accept may ask a follow-up question, which stays pending', () => {
    confirm.confirm({
      message: 'First?',
      accept: () => confirm.confirm({ message: 'Second?', accept: () => calls.push('second') }),
    });
    confirm.resolve(true);
    expect(confirm.request()?.message).toBe('Second?');
    confirm.resolve(true);
    expect(calls).toEqual(['second']);
  });
});
