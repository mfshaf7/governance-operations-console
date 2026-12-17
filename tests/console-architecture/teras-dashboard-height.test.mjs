import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";
import { dashboardLayoutError } from "../../scripts/guards/shared/teras-structure-contract.guard.mjs";

const region = '<TerasContentRegion scroll role="region" aria-label="Checks" tabIndex={0} />';
const pair = `<TerasDetailGrid variant="balanced">${region}${region}</TerasDetailGrid>`;

function check(height, layout, body = pair, width = "large") {
  const jsx = `<TerasModalShell surfaceId="example-dashboard" width="${width}"
    height=${height} bodyLayout="${layout}">${body}</TerasModalShell>`;
  const source = ts.createSourceFile("example.tsx", jsx, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  assert.equal(source.parseDiagnostics.length, 0);
  return dashboardLayoutError(source.statements[0].expression.openingElement);
}

test("dashboard height selects one explicit scroll layout", () => {
  assert.equal(check('"fill"', "fill", "<TabbedView />"), undefined);
  assert.equal(check('"content"', "scroll", "<Overview />"), undefined);
  assert.equal(check('"primary-zone"', "fill"), undefined);
  assert.equal(check("{'primary-zone'}", "fill"), undefined);
  assert.match(check('"content"', "fill"), /height\/bodyLayout/);
  assert.match(check('"fill"', "scroll"), /height\/bodyLayout/);
  assert.match(check('"primary-zone"', "scroll"), /height\/bodyLayout/);
  assert.match(check('"primary-zone"', "fill", pair, "viewport"), /viewport/);
  assert.match(check('{ready ? "fill" : "content"}', "fill"), /height\/bodyLayout/);
});

test("primary-zone height needs one balanced grid and two scrolling regions", () => {
  const validate = body => check('"primary-zone"', "fill", body);
  assert.match(validate(""), /TerasDetailGrid/);
  assert.match(validate(`<TerasContentFrame>${pair}</TerasContentFrame>`), /TerasDetailGrid/);
  assert.match(validate(pair.replace("balanced", "media")), /balanced/);
  assert.match(validate(pair.replace(region, "")), /two independently/);
  assert.match(validate(pair.replace(region, region + region)), /two independently/);
  assert.match(validate(pair.replace("scroll", "scroll={false}")), /scrollable/);
  assert.match(validate(pair.replaceAll("scroll", "")), /scrollable/);
});
