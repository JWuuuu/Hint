import { onboardingDetails } from "./onboardingDetails";
import { validBirthDate, birthDetailsError, NAME_LIMIT, CITY_LIMIT } from "../../lib/birthDetails";
import { useLayoutEffect, useId, useRef, useState } from "react";
import { ACCENT, GLASS } from "../../modules/hold/atmosphere";
import type { Profile, ProfileInput } from "@workspace/api-client-react";
import { useLanguage } from "../../lib/i18n";
import { translateText } from "../../lib/LocalizedText";

/**
 * ProfileForm — the on-brand identity ritual. Captures name + date of birth,
 * with optional birth time / place. Reused for first-entry onboarding and for
 * editing later from the Vault.
 */

interface Props {
  initial?: Profile | null;
  submitLabel: string;
  onSubmit: (input: Omit<ProfileInput, "anonId">) => void | Promise<void>;
  isSaving?: boolean;
  onCancel?: () => void;
}

function Field({
  label,
  children,
  optional,
  optionalText = "optional",
}: {
  label: string;
  children: React.ReactNode;
  optional?: boolean;
  optionalText?: string;
}) {
  return (
    <label className="block min-w-0">
      <span
        className="font-serif text-[10px] leading-relaxed uppercase tracking-[0.28em] flex flex-wrap items-center gap-x-2 gap-y-1 mb-2 [overflow-wrap:anywhere]"
        style={{ color: GLASS.muted }}
      >
        {label}
        {optional && (
          <span style={{ color: GLASS.faint }} className="tracking-normal lowercase italic">
            {optionalText}
          </span>
        )}
      </span>
      {children}
    </label>
  );
}

const inputClass =
  "min-w-0 w-full min-h-12 rounded-[8px] px-4 py-3 font-serif text-[16px] leading-normal bg-transparent focus:outline-none transition-colors";

const inputStyle = {
  background: "var(--hint-form-field-bg, rgba(0,0,0,0.25))",
  border: `1px solid ${GLASS.border}`,
  color: GLASS.text,
} as const;

function formatBirthDateInput(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 4) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 4)}-${digits.slice(4)}`;
  return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6)}`;
}

function isCompleteBirthDate(value: string) {
  return validBirthDate(value);
}

export function ProfileForm({
  initial,
  submitLabel,
  onSubmit,
  isSaving,
  onCancel,
}: Props) {
  const { t, language } = useLanguage();
  const [name, setName] = useState(initial?.name ?? "");
  const [birthDate, setBirthDate] = useState(formatBirthDateInput(initial?.birthDate ?? ""));
  const [birthTime, setBirthTime] = useState(initial?.birthTime ?? "");
  const [birthPlace, setBirthPlace] = useState(initial?.birthPlace ?? "");
  const [error, setError] = useState<"required" | "save" | null>(null);
  const errorId = useId();
  const nameInput = useRef<HTMLInputElement>(null);
  const dateInput = useRef<HTMLInputElement>(null);
  const timeInput = useRef<HTMLInputElement>(null);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  const cityInput = useRef<HTMLInputElement>(null);
  const nameLong = name.trim().length > NAME_LIMIT;
  const cityLong = birthPlace.trim().length > CITY_LIMIT;
  const nameInvalid = !name.trim() || nameLong;
  const dateInvalid = !isCompleteBirthDate(birthDate);
  const timeInvalid = !dateInvalid && Boolean(birthDetailsError({ birthDate, birthTime }));
  useLayoutEffect(() => { if (error === "save") errorMessage.current?.focus(); }, [error]);

  const canSubmit = !nameInvalid && !dateInvalid && !timeInvalid && !cityLong;

  const submitting = useRef(false);
  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting.current || isSaving) return;
    if (!canSubmit) {
      setError("required");
      (nameInvalid ? nameInput : dateInvalid ? dateInput : timeInvalid ? timeInput : cityInput).current?.focus();
      return;
    }
    setError(null);
    submitting.current = true;
    try {
      await onSubmit({
        name: name.trim(),
        birthDate,
        latitude: birthPlace === initial?.birthPlace ? initial?.latitude : null,
        longitude: birthPlace === initial?.birthPlace ? initial?.longitude : null,
        timezone: birthPlace === initial?.birthPlace ? initial?.timezone : null,
        timezoneOffset: birthPlace === initial?.birthPlace && birthDate === initial?.birthDate ? initial?.timezoneOffset : null,
        birthTime: birthTime.trim() || undefined,
        birthPlace: birthPlace.trim() || undefined,
      });
    } catch {
      setError("save");
    } finally {
      submitting.current = false;
    }
  }

  const validationMessage = nameLong ? onboardingDetails[language].nameLimit
    : !nameInvalid && !dateInvalid && !timeInvalid && cityLong ? onboardingDetails[language].cityLimit
    : t("profile.requiredError");

  return (
    <form aria-busy={Boolean(isSaving)} onSubmit={handleSubmit} className="flex flex-col gap-5">
      <Field label={t("profile.nameLabel")}>
        <input
          type="text"
          maxLength={NAME_LIMIT}
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("profile.namePlaceholder")}
          autoComplete="name"
          className={inputClass}
          style={inputStyle}
          ref={nameInput}
          aria-invalid={error === "required" && nameInvalid}
          aria-describedby={error === "required" && nameInvalid ? errorId : undefined}
          data-testid="input-name"
        />
      </Field>

      <Field label={t("profile.birthLabel")}>
        <input
          type="text"
          value={birthDate}
          onChange={(e) => setBirthDate(formatBirthDateInput(e.target.value))}
          onInput={(e) => setBirthDate(formatBirthDateInput(e.currentTarget.value))}
          placeholder="YYYY-MM-DD"
          autoComplete="bday"
          inputMode="numeric"
          maxLength={10}
          pattern="\d{4}-\d{2}-\d{2}"
          className={inputClass}
          style={inputStyle}
          ref={dateInput}
          aria-invalid={error === "required" && dateInvalid}
          aria-describedby={error === "required" && dateInvalid ? errorId : undefined}
          data-testid="input-birthdate"
        />
      </Field>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label={t("profile.timeLabel")} optional optionalText={t("profile.optional")}>
          <input
            type="time"
            value={birthTime}
            onChange={(e) => setBirthTime(e.target.value)}
            className={inputClass}
            style={inputStyle}
            ref={timeInput}
          aria-invalid={error === "required" && timeInvalid}
          aria-describedby={error === "required" && timeInvalid ? errorId : undefined}
          data-testid="input-birthtime"
          />
        </Field>
        <Field label={t("profile.placeLabel")} optional optionalText={t("profile.optional")}>
          <input
            type="text"
            maxLength={CITY_LIMIT}
            ref={cityInput}
            aria-invalid={error === "required" && cityLong}
            aria-describedby={error === "required" && cityLong ? errorId : undefined}
            value={birthPlace}
            onChange={(e) => setBirthPlace(e.target.value)}
            placeholder={t("profile.cityPlaceholder")}
            className={inputClass}
            style={inputStyle}
            data-testid="input-birthplace"
          />
        </Field>
      </div>

      {error && (
        <p ref={errorMessage} id={errorId} tabIndex={-1} role="alert" className="font-sans text-[12px] leading-relaxed [overflow-wrap:anywhere]" style={{ color: GLASS.text }}>
          {error === "required" ? validationMessage : translateText("Could not save your birth details. Please try again.", language)}
        </p>
      )}

      <div className="flex flex-col gap-3 mt-2">
        <button
          type="submit"
          disabled={isSaving}
          className="inline-flex min-h-12 items-center justify-center w-full rounded-[8px] px-4 py-3 font-serif text-[12px] leading-relaxed uppercase tracking-[0.24em] [overflow-wrap:anywhere] transition-opacity disabled:opacity-50"
          style={{
            background: "rgba(206,178,110,0.14)",
            border: "1px solid rgba(206,178,110,0.34)",
            color: ACCENT.gold,
          }}
          aria-describedby={error ? errorId : undefined}
          data-testid="button-save-profile"
        >
          {isSaving ? t("profile.keeping") : submitLabel}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-11 min-w-11 font-serif text-[11px] uppercase tracking-[0.22em] py-2"
            style={{ color: GLASS.faint }}
          >
            {t("profile.cancel")}
          </button>
        )}
      </div>
    </form>
  );
}
