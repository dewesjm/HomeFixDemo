import { downloadFile, textBase64 } from './download-file';

const fromBase64 = (b64: string) => new TextDecoder().decode(Uint8Array.from(atob(b64), c => c.charCodeAt(0)));

describe('textBase64', () => {
  it('encodes text as UTF-8, so accents and symbols survive', () => {
    expect(fromBase64(textBase64('Größe ½" – ✓'))).toBe('Größe ½" – ✓');
  });

  it('handles text longer than one 8192-byte chunk', () => {
    const text = 'é'.repeat(9000) + 'end';
    expect(fromBase64(textBase64(text))).toBe(text);
  });

  it('is empty for empty text', () => {
    expect(textBase64('')).toBe('');
  });
});

describe('downloadFile', () => {
  it('downloads the decoded bytes under the file name and type, then frees the link', async () => {
    let blob: Blob | undefined;
    let clicked: { href: string; download: string } | undefined;
    spyOn(URL, 'createObjectURL').and.callFake((b: Blob | MediaSource) => { blob = b as Blob; return 'blob:test'; });
    spyOn(URL, 'revokeObjectURL');
    spyOn(HTMLAnchorElement.prototype, 'click').and.callFake(function (this: HTMLAnchorElement) {
      clicked = { href: this.href, download: this.download };
    });

    downloadFile({ fileName: 'notes.csv', contentType: 'text/csv', base64: textBase64('a,b\r\n1,"x, y"') });

    expect(clicked).toEqual({ href: 'blob:test', download: 'notes.csv' });
    expect(blob!.type).toBe('text/csv');
    expect(await blob!.text()).toBe('a,b\r\n1,"x, y"');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:test');
  });
});
