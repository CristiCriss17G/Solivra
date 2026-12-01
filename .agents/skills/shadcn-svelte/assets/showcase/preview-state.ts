// Spread onto a component to pin a state without interaction.
export function previewState(state: string): {
	"data-preview"?: string;
	disabled?: boolean;
} {
	if (state === "disabled") {
		return { disabled: true };
	}

	if (["active", "focus", "hover"].includes(state)) {
		return { "data-preview": state };
	}

	return {};
}
