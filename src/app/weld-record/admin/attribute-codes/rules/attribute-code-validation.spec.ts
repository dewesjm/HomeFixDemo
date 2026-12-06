import { attributeCodeError } from './attribute-code-validation';

describe('attributeCodeError', () => {
  const others = [{ code: 'PR', description: 'PT ROOT IF ID-VT / NO RT' }];

  it('accepts a new code with a description', () => {
    expect(attributeCodeError({ code: ' ZZ ', description: 'Test' }, others)).toBe('');
  });

  it('needs a code and a description', () => {
    expect(attributeCodeError({ code: '', description: 'Test' }, others)).toBe('Enter a Code and a Description');
    expect(attributeCodeError({ code: 'ZZ', description: '  ' }, others)).toBe('Enter a Code and a Description');
  });

  it('refuses a code already listed, ignoring case', () => {
    expect(attributeCodeError({ code: 'pr ', description: 'Test' }, others)).toBe('Attribute code already exists');
  });
});
