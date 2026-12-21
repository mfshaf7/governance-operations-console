import type {RepositoryLifecycleReview} from "./repository-lifecycle-live-types.ts";

export function verifyRepositoryLifecycleReview(input: unknown, id: string, action: string) {
  const report = input as RepositoryLifecycleReview;
  const digest = report?.impact_assessment_ref?.digest;
  const counts = [report?.consumers?.repos, report?.consumers?.products, report?.consumers?.components];
  if (!report || !/^[1-9][0-9]{0,31}$/.test(id) || report.repository_id !== id ||
      !["archive-provider", "unarchive-provider"].includes(action) || report.action !== action ||
      typeof report.full_name !== "string" || !/^[a-z0-9-]+\/[a-z0-9_.-]+$/i.test(report.full_name) ||
      typeof report.provider_version !== "string" || !report.provider_version.trim() || report.provider_version.length > 256 ||
      !/^sha256:[a-f0-9]{64}$/.test(report.binding_digest) || !/^sha256:[a-f0-9]{64}$/.test(digest) ||
      report.impact_assessment_ref.uri !== "wgcf://repository-lifecycle/impact/" + digest.slice(7) ||
      !counts.every(c => Number.isSafeInteger(c) && c >= 0) ||
      counts.reduce((a,b) => a+b, 0) !== report.finding_count ||
      report.blocking_finding_count !== (action === "archive-provider" ? report.finding_count : 0)) {
    throw new Error("The repository check did not match the selected action.");
  }
  return report;
}
