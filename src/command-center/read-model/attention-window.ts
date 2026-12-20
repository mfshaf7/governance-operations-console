import { compareCommandCenterAttention, type AttentionRank, type CommandCenterAttentionCandidate as Candidate,
  type CommandCenterAttentionSnapshot, type CommandCenterAttentionUrgency } from "./command-center-attention.ts";
import type { ConsoleReviewPages } from "../../console-integration/attention-contract.ts";

export type AttentionFilter = { query: string; urgency: "all" | CommandCenterAttentionUrgency; decisions?: boolean; queue?: "review"|"confirmation"|"repository" };
export type AttentionWindow = { rows: readonly Candidate[]; total: number; offset: number };
export const attentionPageSize = 100;

export function matchesAttention(item: Candidate, filter: AttentionFilter) {
  if (filter.queue==="confirmation" && item.attentionClass!=="recovery") return false;
  if (filter.queue==="repository" && !["required-action","external-follow-up"].includes(item.attentionClass)) return false;
  if ((filter.decisions||filter.queue==="review") && item.attentionClass !== "review" && item.attentionClass !== "decision") return false;
  if (filter.urgency !== "all" && filter.urgency !== item.urgency) return false;
  return !filter.query || [item.attentionClass, item.owner.label, item.requiredMove.label,
    item.source.authority, item.subject.ref, item.subject.title].some(value => value.toLowerCase().includes(filter.query));
}

type Reference = { rank: AttentionRank; source: ConsoleReviewPages; index: number };
type Item = {rank: Candidate} | Reference;

export function deferredReviews(snapshot: CommandCenterAttentionSnapshot) {
  return snapshot.sources.flatMap(s => s.registration.disposition === "admitted" && s.source.freshness === "current"
    && s.reviews && !snapshot.issues.some(issue => issue.sourceId === s.registration.id) ? [s.reviews] : []);
}

// Rank matches together across sources. Load at most the visible review
// positions after sorting. Older or evicted indexes use verified pages.
export async function rankAttention(snapshot: CommandCenterAttentionSnapshot, filter: AttentionFilter, signal: AbortSignal) {
  const remote=priorityPages(snapshot);
  if(remote&&(filter.urgency==="normal"||filter.urgency==="all"))return rankPages(snapshot,remote,filter,signal);
  const indexed = new Set<ConsoleReviewPages>();
  const items: Item[] = snapshot.candidates.filter(item => matchesAttention(item,filter)).map(rank => ({rank}));
  if (filter.urgency === "all" || filter.urgency === "normal") {
    for (const source of (!filter.queue || filter.queue==="review" ? deferredReviews(snapshot) : [])) {
      signal.throwIfAborted();
      const found = filter.query && source.search ? await source.search(filter.query,signal) : null;
      const include = (index: number) => items.push({rank:{candidateId:source.ids[index],urgency:"normal",
        attentionClass:"review",dueAt:null,reviewAt:null,ownerRank:40},source,index});
      if (found !== null) {
        signal.throwIfAborted();
        indexed.add(source);
        found.forEach(include);
      } else if (filter.query) {
        for (let page = 0; page < source.starts.length; page++) {
          signal.throwIfAborted();
          const records = await source.read(page,signal);
          records.forEach((candidate,i) => {
            if (matchesAttention(candidate,filter)) include(source.starts[page]+i);
          });
        }
      } else {
        source.ids.forEach((_,index) => include(index));
      }
    }
  }
  items.sort((a,b) => compareCommandCenterAttention(a.rank,b.rank));
  return async (offset: number, lifetime: AbortSignal): Promise<AttentionWindow> => {
    const visible = items.slice(offset, offset + attentionPageSize);
    const rows = new Array<Candidate>(visible.length);
    const needed = new Map<ConsoleReviewPages,number[]>();
    visible.forEach((item,i) => {
      if (!("source" in item)) { rows[i] = item.rank; return; }
      const positions = needed.get(item.source) ?? [];
      positions.push(i);
      needed.set(item.source,positions);
    });
    const assign = (i: number, candidate: Candidate) => {
      if (!candidate || candidate.candidateId !== visible[i].rank.candidateId ||
          compareCommandCenterAttention(candidate,visible[i].rank) !== 0 || !matchesAttention(candidate,filter))
        throw Error("The priority order changed. Refresh the overview.");
      rows[i] = candidate;
    };
    for (const [source,positions] of needed) {
      lifetime.throwIfAborted();
      const indices = positions.map(i => (visible[i] as Reference).index);
      if (indexed.has(source) && source.select) {
        const records = await source.select(indices,lifetime);
        if (records) {
          positions.forEach((i,j) => assign(i,records[j]));
          continue;
        }
      }
      // The accelerator may expire between searching and opening a page.
      const pages = new Map<number,number[]>();
      indices.forEach((index,j) => {
        let page = source.starts.length - 1;
        while (page > 0 && source.starts[page] > index) page--;
        const group = pages.get(page) ?? [];
        group.push(j);
        pages.set(page,group);
      });
      for (const [page,group] of pages) {
        lifetime.throwIfAborted();
        const records = await source.read(page,lifetime);
        for (const j of group) assign(positions[j],records[indices[j]-source.starts[page]]);
      }
    }
    lifetime.throwIfAborted();
    return {rows,total:items.length,offset};
  };
}

export function priorityPages(snapshot:CommandCenterAttentionSnapshot) {
  return snapshot.sources.find(s=>s.priorities && s.registration.disposition==="admitted" &&
    s.source.freshness==="current" && !snapshot.issues.some(issue=>issue.sourceId===s.registration.id))?.priorities;
}

// All Proposal actions in one class share the same rank and ID prefix.
// Interleave three ranges with the individual local actions. Expand only
// the visible interval of each range, even when a search matches everything.
async function rankPages(snapshot:CommandCenterAttentionSnapshot,remote:NonNullable<ReturnType<typeof priorityPages>>,
    filter:AttentionFilter,signal:AbortSignal) {
  const {query}=filter;
  const first=query?await remote.read(query,0,attentionPageSize,signal):null;
  const counts=first?.counts??remote.counts;
  const blocks:{rank:AttentionRank;size:number;row?:Candidate;start:number}[]=
    snapshot.candidates.filter(row=>matchesAttention(row,filter)).map(row=>({rank:row,size:1,row,start:0}));
  let start=0;
  for(const group of ["confirmation","repository","review"] as const){
    const size=counts[group];
    if(size&&(!filter.queue||filter.queue===group)&&(!filter.decisions||group==="review")){
      const attentionClass=group==="confirmation"?"recovery":group==="repository"?"required-action":"review";
      blocks.push({rank:{candidateId:"proposal:",urgency:"normal",attentionClass,dueAt:null,reviewAt:null,ownerRank:40},size,start});
    }
    start+=size;
  }
  blocks.sort((a,b)=>compareCommandCenterAttention(a.rank,b.rank));
  const total=blocks.reduce((n,b)=>n+b.size,0);
  return async(offset:number,lifetime:AbortSignal):Promise<AttentionWindow>=>{
    // Proposal queues are consecutive in the service, even when other
    // sources appear between them on screen. Read each adjacent range once.
    const rows:Candidate[]=[];
    const ranges:{cursor:number;limit:number;destination:number;rank:AttentionRank}[]=[];
    let position=0;
    for(const block of blocks){
      const from=Math.max(offset-position,0),end=Math.min(block.size,offset+attentionPageSize-position);
      const destination=position+from-offset;
      position+=block.size;
      if(from>=end)continue;
      if(block.row)rows[destination]=block.row;
      else ranges.push({cursor:block.start+from,limit:end-from,destination,rank:block.rank});
    }
    if (ranges.length) {
      lifetime.throwIfAborted();
      // The filter selects either a single queue or the full ordered list.
      const cursor = ranges[0].cursor;
      const limit = ranges.reduce((sum, range) => sum + range.limit, 0);
      const page = first && cursor + limit <= first.rows.length
        ? first.rows.slice(cursor, cursor + limit)
        : (await remote.read(query, cursor, limit, lifetime)).rows;
      for (const range of ranges) {
        const start = range.cursor - cursor;
        const slice = page.slice(start, start + range.limit);
        if (slice.length !== range.limit || slice.some(row =>
          row.attentionClass !== range.rank.attentionClass || !matchesAttention(row, filter)
        )) throw Error("The priority order changed. Refresh the overview.");
        slice.forEach((row, index) => { rows[range.destination + index] = row; });
      }
    }
    lifetime.throwIfAborted();
    return {rows,total,offset};
  };
}
