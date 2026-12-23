import { expect } from "@playwright/test";

// The source and destination deliberately have different numbers. An unfiltered
// list must never accidentally satisfy a request for the source or the Epic.
export async function watchIntakeEntry(page, prototype = false) {
  const queries = [], details = [], deliveryReads = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith("/api/delivery/")) deliveryReads.push(url.pathname + url.search);
  });
  const row = {
    delivery_id: "delivery-901", title: "Review the pilot results", source_kind: prototype ? "prototype" : "proposal",
    owner: "sample", status: "consumed", source_id: prototype ? "delivery-ingress:prototype:sample" : "proposal-handoff:idea-851:version-17",
    source_ref: prototype ? "record://prototypes/proposal-851" : "openproject://work_packages/851", receipt_ref: "receipt:target",
  };
  await page.route("**/api/delivery/intake?**", route => {
    const query = new URL(route.request().url()).searchParams;
    const now = new Date().toISOString();
    if (query.get("view") === "register") {
      const q = query.get("q") ?? "";
      queries.push(q);
      const rows = ["",row.delivery_id,row.source_ref].includes(q) ? [row] : [];
      return route.fulfill({json: {mode:"live", status:"current", projection: {
        schema_version:1, workflow_id:"delivery-intake-register", scope:"history", revision:"a".repeat(64),
        counts:{consumed:rows.length,unverified:0}, selection:{query:q,owner:"all",status:"all",origin:"all"},
        limit:25, offset:0, total:rows.length, owners:["sample"], rows, next_cursor:null, projected_at:now,
      }}});
    }
    details.push(query.get("delivery_id"));
    const target = "openproject://work_packages/901";
    return route.fulfill({json:{mode:"live",projection:{
      page:{number:1,has_more:false}, inspected_target_refs:[target],
      sources:[{...row, state:"consumed", target_ref:target, source_version:"not-projected",
        owner_repo:row.owner, packet_ref:row.source_id,
        custody:{classification:"non-source-work",repository_gate_state:"not-required",owner:row.owner,rationale:"Project planning"},
        actor:null, recorded_at:null, receipt_digest:null, evidence_refs:[]}],
      issues:[], observed_at:now, source_revision:"sha256:"+"a".repeat(64),
    }}});
  });
  return {queries, details, deliveryReads};
}

export async function checkIntakeEntry(page, reads, lookup) {
  const dialog = page.getByRole("dialog",{name:"Handoff summary", exact:true});
  await expect(dialog).toContainText("Received by Delivery");
  await dialog.getByText("Original evidence",{exact:true}).click();
  await expect(dialog).toContainText("receipt:target");
  expect(reads.queries).toEqual([lookup]);
  expect(reads.details).toEqual(["delivery-901"]);
  await dialog.getByRole("button",{name:"Back to Home",exact:true}).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator('[data-delivery-workspace-section="home"]')).toHaveAttribute("aria-current","page");
  await page.locator('[data-delivery-workspace-section="intake"]').click();
  await page.locator("button").filter({hasText:/^Linked Epics$/i}).click();
  await expect(page.getByRole("table",{name:"Delivery intake",exact:true})).toContainText("Review the pilot results");
  await expect(dialog).toBeHidden();
  expect(reads.queries).toEqual([lookup,""]);
  expect(reads.details).toEqual(["delivery-901"]);
}
