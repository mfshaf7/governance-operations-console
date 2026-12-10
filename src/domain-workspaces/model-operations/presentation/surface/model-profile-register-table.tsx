import {
  TerasActionButton,
  TerasRecordCellText,
  TerasRecordTable,
  type TerasRecordTableColumn,
  TerasStatusPill,
} from "@/teras";

import { modelProfileAvailability } from "../../read-model/selectors/model-profile-selectors.ts";
import type { ModelProfileRecord } from "../../read-model/types/model-operations-types.ts";
import {
  modelProfileTitle,
  modelProfileAvailabilityLabel,
  modelProfileAvailabilityTone,
  modelProfileLifecycleLabel,
  modelProfileResolutionLabel,
} from "../shared/model-profile-display-model.ts";

export function ModelProfileRegisterTable({
  onInspectProfile,
  onSelectProfile,
  profiles,
  rowOffset,
  selectedProfileId,
}: {
  onInspectProfile: (profile: ModelProfileRecord) => void;
  onSelectProfile: (profile: ModelProfileRecord) => void;
  profiles: ModelProfileRecord[];
  rowOffset: number;
  selectedProfileId: string | null;
}) {
  const columns: Array<TerasRecordTableColumn<ModelProfileRecord>> = [
    {
      header: "Profile",
      intent: "primary",
      key: "profile",
      render: (profile) => (
        <TerasRecordCellText
          description={profile.policy.profileId}
          title={modelProfileTitle(profile)}
        />
      ),
    },
    {
      header: "Lifecycle",
      intent: "status",
      key: "lifecycle",
      render: (profile) => (
        <TerasStatusPill
          tone={modelProfileAvailabilityTone(modelProfileAvailability(profile))}
        >
          {modelProfileLifecycleLabel(profile.policy.lifecycle)}
        </TerasStatusPill>
      ),
    },
    {
      header: "Availability",
      intent: "status",
      key: "access",
      render: (profile) => {
        const availability = modelProfileAvailability(profile);

        return (
          <TerasStatusPill tone={modelProfileAvailabilityTone(availability)}>
            {modelProfileAvailabilityLabel(availability)}
          </TerasStatusPill>
        );
      },
    },
    {
      header: "Model selection",
      intent: "secondary",
      key: "resolution",
      render: (profile) => {
        const selection = modelProfileResolutionLabel(profile);
        const provider = profile.policy.provider;

        return profile.evidenceScope !== "policy-summary" && provider && provider !== selection
          ? <TerasRecordCellText title={selection} description={provider} />
          : selection;
      },
    },
    {
      header: "Action",
      intent: "action",
      key: "action",
      render: (profile) => (
        <TerasActionButton
          onClick={(event) => {
            event.stopPropagation();
            onInspectProfile(profile);
          }}
          size="table-compact"
          emphasis="secondary"
        >
          Inspect
        </TerasActionButton>
      ),
    },
  ];

  return (
    <TerasRecordTable
      ariaLabel="Purpose profiles"
      columns={columns}
      fill
      getRowId={(profile) => profile.policy.profileId}
      onSelect={onSelectProfile}
      rows={profiles}
      rowOffset={rowOffset}
      selectedRowId={selectedProfileId}
    />
  );
}
