// Keep read failures separate from command results. Never display the raw server error.
export function modelAccessDenied(cause: unknown) {
  const status = (cause as { status?: unknown } | null)?.status;
  return status === 401 || status === 403;
}

export function modelReadFailure(cause: unknown, label: string, detail: string, retryLabel = "Retry") {
  return modelAccessDenied(cause)
    ? { label: "Access denied", detail: "Check your sign-in or permissions.", retryLabel: "Check access again" }
    : { label, detail, retryLabel };
}
