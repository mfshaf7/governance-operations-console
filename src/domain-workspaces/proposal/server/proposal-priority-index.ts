import type { ProposalAction } from "../live-runtime/proposal-live-types.ts";
import { actionDigest } from "../live-runtime/proposal-action-pages.ts";
import { proposalReviewLabels } from "../read-model/proposal-required-move.ts";

// A disposable accelerator for the already authorized overview. One operator
// per installation. A different scope replaces this index. The cookie, caller
// secret and search text are never stored. No partial index answers a search.
const lifetime = 300_000;
const maxActions = 40_000;
const maxText = 4_000_000;
// A position fits in two bytes. Bound the additional search table by
// three entries per character, even when all titles differ. A bucket can
// contain several strings. Always verify the actual title or ID afterwards.
const buckets = 65536;

function bucket(text: string, start: number, width: number) {
  let key = text.charCodeAt(start);
  if (width > 1) key = key * 257 + text.charCodeAt(start+1);
  if (width > 2) key = key * 263 + text.charCodeAt(start+2);
  return key & (buckets - 1);
}

function buildTerms(rows: ProposalAction[], titles: string[]) {
  const offsets = new Uint32Array(buckets+1);
  const last = new Uint16Array(buckets);
  // Count each review once in a bucket, then fill exactly sized ranges.
  function collect(positions?: Uint16Array) {
    last.fill(0);
    for (let i = 0; i < rows.length; i++) {
      for (const field of [titles[i],rows[i].id]) {
        for (let at = 0; at < field.length; at++) {
          for (let width = 1; width <= 3 && at + width <= field.length; width++) {
            const key = bucket(field,at,width);
            if (last[key] === i+1) continue;
            last[key] = i+1;
            if (positions) positions[--offsets[key]] = i;
            else offsets[key]++;
          }
        }
      }
    }
  }
  collect();
  for (let i = 1; i <= buckets; i++) offsets[i] += offsets[i-1];
  const positions = new Uint16Array(offsets[buckets]);
  collect(positions);
  return (query: string) => {
    const width = Math.min(3,query.length);
    let start = 0, size = positions.length;
    for (let i = 0; width && i <= query.length - width; i++) {
      const key = bucket(query,i,width);
      const count = offsets[key+1] - offsets[key];
      if (count < size) { start = offsets[key]; size = count; }
      if (!size) break;
    }
    return positions.subarray(start,start+size);
  };
}

type State = {
  key: string; expires: number; cursor: string | null; digests: string[];
  rows: ProposalAction[]; titles: string[]; terms?: ReturnType<typeof buildTerms>;
  positions: Map<ProposalAction["status"], number[]>; length: number;
  signature?: string;
};

export function createPriorityIndex() {
  let state: State | undefined;
  let expiry: ReturnType<typeof setTimeout> | undefined;

  function drop() {
    clearTimeout(expiry);
    state = undefined;
  }

  async function add(key: string, cursor: string | null, next: string | null,
    actions: ProposalAction[], digest: string | null, recheck: boolean) {
    if (cursor === null) {
      drop();
      if (!next || recheck) return;
      state = {key, cursor, expires: Date.now()+lifetime, rows: [], titles: [],
        positions: new Map(), digests: [], length: 0};
      expiry = setTimeout(drop, lifetime);
      expiry.unref?.();
    }
    const index = state;
    if (!index || index.key !== key || index.signature || index.cursor !== cursor) return;
    if (recheck || Date.now() >= index.expires || index.rows.length + actions.length > maxActions) return drop();
    if (digest) index.digests.push(digest);
    for (const action of actions) {
      const title = action.title.toLowerCase();
      index.length += title.length + action.id.length + action.updatedAt.length + action.version.length;
      if (index.length > maxText) return drop();
      const i = index.rows.length;
      index.rows.push(action);
      index.titles.push(title);
      const group = index.positions.get(action.status) ?? [];
      group.push(i);
      index.positions.set(action.status, group);
    }
    index.cursor = next;
    if (!next && index.digests.length < 2) return drop();
    if (!next) {
      index.terms = buildTerms(index.rows,index.titles);
      index.signature = await actionDigest(index.digests);
    }
  }

  function lookup(key: string, signature: string) {
    const index = state;
    const terms = index?.terms;
    if (!index || !terms || index.key !== key || !index.signature || index.signature !== signature ||
        Date.now() < index.expires - lifetime || Date.now() >= index.expires) return null;
    return {
      size: index.rows.length,
      page(positions: number[]) {
        return positions.map(i => index.rows[i]);
      },
      search(query: string) {
        const matches = new Set<number>();
        for (const [status, positions] of index.positions) {
          if (proposalReviewLabels(status).some(s => s.toLowerCase().includes(query))) {
            for (const i of positions) matches.add(i);
          }
        }
        // A substring must contain its rarest three-character part. Verify
        // that shortlist literally, including punctuation and Unicode.
        let examined = 0;
        const shortlist = matches.size === index.rows.length ? [] : terms(query);
        for (const i of shortlist) {
          if (matches.has(i)) continue;
          examined++;
          if (index.titles[i].includes(query) || index.rows[i].id.includes(query)) matches.add(i);
        }
        return { matches: Array.from(matches), examined };
      },
    };
  }

  return {add, lookup, drop};
}

export const priorityIndex = createPriorityIndex();
