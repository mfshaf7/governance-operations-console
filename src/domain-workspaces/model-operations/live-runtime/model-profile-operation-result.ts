import { profileLifecycleOperation, ProfileLifecycleError } from "./model-profile-lifecycle-client.ts";
import type { ProfileLifecycleOperation } from "../work-model/profile-requests/model-profile-lifecycle-contract.ts";

const uncertain = (cause: unknown) =>
  cause instanceof ProfileLifecycleError && (cause.status === null || cause.status === 408 || cause.status >= 500);
const pause = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

/** Send a decision once. A lost reply permits reads of that same operation only. */
export async function runProfileAction(
  requestId: string,
  action: string,
  previous: string | null,
  following: () => void,
  signal: AbortSignal,
  wait = pause,
): Promise<ProfileLifecycleOperation> {
  signal.throwIfAborted();
  try {
    return await profileLifecycleOperation(requestId, { action, expected_operation_digest: previous });
  } catch (cause) {
    if (!uncertain(cause)) throw cause;
  }
  signal.throwIfAborted();
  following();
  const deadline = Date.now() + 120_000;
  for (let attempt = 0; attempt < 25; attempt++) {
    if (attempt) await wait(Math.min(attempt * 1000, 5000));
    signal.throwIfAborted();
    if (Date.now() > deadline) break;
    try {
      const current = await profileLifecycleOperation(requestId);
      signal.throwIfAborted();
      // An unchanged verified record cannot confirm a later rollback.
      if (!current.operation_digest || current.operation_digest === previous) continue;
      if (current.error || ["awaiting-review", "verified", "declined", "runtime-unverified"].includes(current.state))
        return current;
    } catch (cause) {
      if (!uncertain(cause)) throw cause;
    }
  }
  throw new ProfileLifecycleError("The result is still unconfirmed. Check the original operation before taking another action.", null);
}
