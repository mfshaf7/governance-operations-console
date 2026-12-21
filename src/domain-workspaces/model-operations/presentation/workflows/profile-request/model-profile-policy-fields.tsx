"use client";
import { ruleFeedback } from "../../shared/model-input-feedback.ts";
import { TerasContentTray, TerasFieldGrid, TerasFieldStack, TerasTechnicalDetails, TerasNoteField, TerasTextField } from "@/teras";
import { profileManagedLimitMetadata } from "../../shared/model-profile-lifecycle-view-model.ts";
export function ModelProfilePolicyFields({
  scope,
  limits,
  currentLimits,
  disabled,
  onScopeChange,
  onLimitChange,
}: {
  scope: string;
  limits: Record<string, string>;
  currentLimits: Record<string, number>;
  disabled: boolean;
  onScopeChange: (value: string) => void;
  onLimitChange: (key: string, value: string) => void;
}) {
  return (
    <>
      <TerasContentTray
        kicker="Data access"
        description="List one permitted input per line. Profile names and rules go into source review. Keep private content and secrets out of the request."
      />
      <TerasNoteField
        label="Approved input scope"
        minimumHeight="short"
        value={scope}
        helper={<span role="status">{ruleFeedback(scope, true).hint}</span>}
        maxLength={10000}
        disabled={disabled}
        onValueChange={onScopeChange}
      />
      <TerasContentTray
        kicker="Operating limits"
        description="Leave fields blank to keep the values shown. Providers may apply lower limits."
      >
        <TerasFieldGrid columns={2}>
          {(
            [
              ["max_request_bytes", "Request size limit (bytes)", 1024, 1000000],
              ["max_output_tokens", "Response tokens — supported providers", 1, 32768],
              ["timeout_seconds", "Time limit (seconds)", 1, 300],
            ] as const
          ).map(([key, label, min, max]) => (
            <TerasFieldStack key={key}>
              <TerasTextField
                label={label}
                type="number"
                min={min}
                max={max}
                helper={
                  currentLimits[key] > max
                    ? "Leave blank to keep " + currentLimits[key] + ". New values must be " + min + "–" + max + "."
                    : limits[key] && currentLimits[key] !== undefined
                      ? "Default · " + currentLimits[key]
                      : undefined
                }
                value={limits[key] ?? ""}
                placeholder={currentLimits[key] === undefined ? "Keep current setting" : String(currentLimits[key])}
                disabled={disabled}
                onValueChange={(value) => onLimitChange(key, value)}
              />
            </TerasFieldStack>
          ))}
        </TerasFieldGrid>
        <TerasTechnicalDetails summary="Provider limits and retry rules" items={profileManagedLimitMetadata()} />
      </TerasContentTray>
    </>
  );
}
