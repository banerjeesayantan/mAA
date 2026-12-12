import { parseAgentId } from '@/lib/ids';

describe('parseAgentId', () => {
  it('accepts a well-formed UUID', () => {
    const id = '3f2b8c1e-5d4a-4b6c-9e7f-0a1b2c3d4e5f';
    expect(parseAgentId(id)).toBe(id);
  });
  it.each([
    undefined,
    '',
    'abc',
    '../etc/passwd',
    "1' or '1'='1",
    ['a', 'b'],
    '3f2b8c1e5d4a4b6c9e7f0a1b2c3d4e5f',
  ])('rejects %p', (v) => {
    expect(parseAgentId(v as string | string[] | undefined)).toBeNull();
  });
});
