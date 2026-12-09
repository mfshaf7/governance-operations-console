"use client";

import { useEffect, useState } from "react";
import { readRepositoryCustodyRegister } from "../repository/index.ts";
import { repositoryFulfilmentForProposal } from "./proposal-repository-custody.ts";

export type ProposalRepositoryFulfilment =
  | { status: "confirmation-pending"; repositoryName?: string; repositoryUrl?: string }
  | { status: "checking" | "needs-repository" | "in-progress" | "needs-review" | "unavailable" };

export function useProposalRepositoryFulfilment(proposalId: string | undefined): ProposalRepositoryFulfilment | null {
  const [result, setResult] = useState<{ proposalId: string; fulfilment: ProposalRepositoryFulfilment } | null>(null);

  useEffect(() => {
    if (!proposalId) return;

    const controller = new AbortController();
    const setFulfilment = (fulfilment: ProposalRepositoryFulfilment) => {
      if (!controller.signal.aborted) setResult({ proposalId, fulfilment });
    };

    void readRepositoryCustodyRegister(fetch, { view: "requests", proposalId, signal: controller.signal })
      .then(({ records, next_cursor: nextCursor }) => {
        const requests = records.filter(record => repositoryFulfilmentForProposal(record, proposalId));
        const readbacks = requests.flatMap(request => request.status === "succeeded" && request.receipt_ref && request.provider_readback
          ? [request.provider_readback] : []);
        const repository = !nextCursor && readbacks.length === 1 ? readbacks[0] : null;

        if (readbacks.length) {
          setFulfilment({ status: "confirmation-pending",
            repositoryName: repository ? `${repository.canonical_owner}/${repository.canonical_name}` : undefined,
            repositoryUrl: repository?.canonical_url,
          });
        } else if (requests.some(request => request.status === "applying")) {
          setFulfilment({ status: "in-progress" });
        } else if (requests.length) {
          setFulfilment({ status: "needs-review" });
        } else {
          setFulfilment({ status: nextCursor ? "unavailable" : "needs-repository" });
        }
      })
      .catch(() => setFulfilment({ status: "unavailable" }));

    return () => controller.abort();
  }, [proposalId]);

  if (!proposalId) return null;
  return result?.proposalId === proposalId ? result.fulfilment : { status: "checking" };
}
