import { useT, type MessageKey } from "../../shared/i18n";
import { Button, Checkbox } from "../../shared/ui";
import {
  CLAUDE_TRANSLATED,
  matchesPreset,
  PROVIDER_CLASSES,
  PROVIDER_PRESETS,
  toggleProvider,
  type ProviderPreset,
  type TokenProvider,
} from "./providers";
import styles from "./ProviderPills.module.css";

const PRESET_LABELS: Record<ProviderPreset, MessageKey> = {
  all: "providers.scope.preset.all",
  claudeCode: "providers.scope.preset.claudeCode",
  codex: "providers.scope.preset.codex",
};

export interface ProviderPillsProps {
  value: readonly TokenProvider[];
  onChange: (value: TokenProvider[]) => void;
  disabled?: boolean;
  /** Shown under the choices, e.g. "Choose at least one provider." */
  error?: string | null;
}

/** Which provider classes a key may reach: presets, then one checkbox per class. */
export function ProviderPills({ value, onChange, disabled = false, error = null }: ProviderPillsProps) {
  const t = useT();
  return (
    <fieldset className={styles.fieldset} disabled={disabled}>
      <legend className={styles.legend}>{t("providers.scope.label")}</legend>
      <div role="group" aria-label={t("providers.scope.presets")} className={styles.presets}>
        {(Object.keys(PROVIDER_PRESETS) as ProviderPreset[]).map((preset) => (
          <Button
            key={preset}
            aria-pressed={matchesPreset(value, preset)}
            className={styles.preset}
            onClick={() => onChange([...PROVIDER_PRESETS[preset]])}
          >
            {t(PRESET_LABELS[preset])}
          </Button>
        ))}
      </div>
      <div className={styles.classes}>
        {PROVIDER_CLASSES.map((provider) => (
          <Checkbox
            key={provider}
            className={styles.pill}
            label={t(`providers.scope.class.${provider}`)}
            checked={value.includes(provider)}
            onChange={() => onChange(toggleProvider(value, provider))}
          />
        ))}
      </div>
      {value.includes("claude") && (
        <Checkbox
          label={t("providers.scope.translated")}
          checked={value.includes(CLAUDE_TRANSLATED)}
          onChange={() => onChange(toggleProvider(value, CLAUDE_TRANSLATED))}
        />
      )}
      <p className={styles.hint}>{t("providers.scope.hint")}</p>
      {error != null && (
        <p role="alert" className={styles.error}>
          {error}
        </p>
      )}
    </fieldset>
  );
}

/** The key's classes as short badges' text, e.g. "Claude, Codex". */
export function useProviderSummary(): (providers: readonly TokenProvider[]) => string {
  const t = useT();
  return (providers) => {
    const classes = PROVIDER_CLASSES.filter((p) => providers.includes(p));
    if (classes.length === PROVIDER_CLASSES.length) return t("providers.scope.everything");
    return classes.map((p) => t(`providers.scope.class.${p}`)).join(", ");
  };
}
