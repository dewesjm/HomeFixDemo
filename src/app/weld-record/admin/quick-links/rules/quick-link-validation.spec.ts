import { quickLinkError } from './quick-link-validation';

describe('quickLinkError', () => {
  const others = [{ id: 'a', label: 'Calendar', url: 'https://example.com/calendar' }];
  const link = (label: string, url: string) => ({ id: 'b', label, url });

  it('accepts a new label and web address', () => {
    expect(quickLinkError(link(' Wiki ', ' http://example.com/wiki '), others)).toBe('');
  });

  it('needs a label and a URL', () => {
    expect(quickLinkError(link('', 'https://example.com'), others)).toBe('Enter a Label and a URL');
    expect(quickLinkError(link('Wiki', '  '), others)).toBe('Enter a Label and a URL');
  });

  it('needs an http or https address', () => {
    for (const url of ['not a url', 'example.com', 'ftp://example.com', 'https://']) {
      expect(quickLinkError(link('Wiki', url), others)).toBe('Enter a URL starting with http:// or https://');
    }
  });

  it('refuses a label or URL already listed, ignoring case', () => {
    expect(quickLinkError(link('calendar', 'https://example.com/x'), others)).toBe('Quick link label already exists');
    expect(quickLinkError(link('Wiki', 'HTTPS://EXAMPLE.COM/calendar'), others)).toBe('Quick link URL already exists');
  });
});
