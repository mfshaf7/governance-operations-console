export class ProposalUpdateFailure extends Error {
  constructor(
    message: string,
    readonly outcome: "rejected" | "source-changed" | "unconfirmed",
    readonly checkOriginal?: () => Promise<boolean>,
  ) {
    super(message);
  }
}
