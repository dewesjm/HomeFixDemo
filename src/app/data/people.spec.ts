import { PEOPLE, searchPeople } from './people';

const names = (q: string, limit?: number, titles?: string[]) =>
  searchPeople(q, limit, titles).map(p => `${p.first} ${p.last}`);

describe('searchPeople', () => {
  it('a blank query (or only the words pernr/id) finds no one', () => {
    expect(searchPeople('')).toEqual([]);
    expect(searchPeople('  ')).toEqual([]);
    expect(searchPeople('PERNR id')).toEqual([]);
  });

  it('matches the start of first name, last name, id or PERNR, case ignored', () => {
    expect(names('ROURKE')).toEqual(['Mike Rourke']);
    expect(names('e10231')).toEqual(['Mike Rourke']);
    expect(names('PERNR 10023101')).toEqual(['Mike Rourke']);
    expect(names('ourke')).toEqual([]);
  });

  it('every word has to match, in any order, punctuation ignored', () => {
    expect(names('carter, john')).toEqual(['John Carter']);
    expect(names('john carter')).toEqual(['John Carter']);
    expect(names('brown kate')).toEqual(['Kate Brown']);
  });

  it('last-name matches come first, then by last and first name', () => {
    expect(names('john')).toEqual(['Amanda Johnson', 'John Johnson', 'Robert Johnson', 'John Carter']);
  });

  it('includeTitles keeps only those titles; limit caps the count', () => {
    expect(searchPeople('johnson', 8, ['Welder']).map(p => p.title)).toEqual(['Welder']);
    const many = searchPeople('e', 3);
    expect(many.length).toBe(3);
    expect(searchPeople('e', 500).length).toBe(PEOPLE.filter(p => p.id.toLowerCase().startsWith('e')).length);
  });
});
