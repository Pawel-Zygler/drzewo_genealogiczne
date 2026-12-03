import { describe, it, expect } from 'vitest';
import { diffNodes } from './cloudflareStore';
import type { Person } from './treeOps';

const p = (id: string, label = id) => ({ id, label, gender: 'male', parents: [], children: [], spouses: [], siblings: [] }) as unknown as Person;

describe('diffNodes', () => {
  it('sends only changed, new and removed people', () => {
    const before = [p('a'), p('b'), p('c')];
    const next = [p('a'), p('b', 'Bartek'), p('d')];
    const { put, remove } = diffNodes(before, next);
    expect(put.map(n => n.id)).toEqual(['b', 'd']);
    expect(remove).toEqual(['c']);
  });
  it('is empty when nothing changed', () => {
    expect(diffNodes([p('a')], [p('a')])).toEqual({ put: [], remove: [] });
  });
});
