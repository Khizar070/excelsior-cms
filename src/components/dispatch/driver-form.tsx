"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Switch } from "@/components/ui/switch";
import { formatPhone, toE164 } from "@/modules/dispatch/phone";
import { CONTACT_LABEL, CONTACT_METHODS, driverFormSchema, type ContactMethodValue, type DriverFormValues } from "@/modules/dispatch/schemas";
import { saveDriverAction as saveDriverActionServer } from "./actions";
import { withSession } from "@/lib/auth/with-session";

// Session ended: the wrapper loads /login (Server Actions never redirect; see src/lib/auth/unauthorised.ts).
const saveDriverAction = withSession(saveDriverActionServer);

export const EMPTY_DRIVER: DriverFormValues = {
  name: "",
  phone: "",
  preferredContact: "VOICE",
  contactMethods: ["VOICE", "SMS"],
  licenseNumber: "",
  active: true,
};

export interface SavedDriver {
  id: string;
  values: DriverFormValues;
}

export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  );
}

/**
 * Driver form (docs/08-screens.md section 8). Renders only the fields inside <form id={formId}>;
 * the caller renders the submit button with `form={formId}`.
 */
export function DriverForm({
  formId,
  driverId,
  initial,
  onSaved,
  onError,
  onBusyChange,
  showActive = true,
}: {
  formId: string;
  driverId: string | null;
  initial: DriverFormValues;
  onSaved: (d: SavedDriver, message: string) => void;
  onError: (message: string) => void;
  onBusyChange?: (busy: boolean) => void;
  showActive?: boolean;
}) {
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<DriverFormValues>({
    resolver: zodResolver(driverFormSchema, undefined, { raw: true }),
    defaultValues: initial,
  });
  const phone = useWatch({ control, name: "phone" });
  const preferred = useWatch({ control, name: "preferredContact" });
  const normalised = toE164(phone ?? "");

  async function submit(values: DriverFormValues) {
    onBusyChange?.(true);
    try {
      const r = await saveDriverAction({ id: driverId, values });
      if (!r.ok) {
        for (const [k, m] of Object.entries(r.fieldErrors ?? {})) setError(k as keyof DriverFormValues, { message: m });
        onError(r.message);
        return;
      }
      onSaved({ id: r.id ?? driverId ?? "", values }, r.message);
    } catch {
      onError("Could not reach the server. Check the connection and try again.");
    } finally {
      onBusyChange?.(false);
    }
  }

  const p = formId;
  return (
    <form id={formId} onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${p}-name`}>Name</Label>
        <Input
          id={`${p}-name`}
          autoComplete="off"
          aria-invalid={!!errors.name}
          aria-describedby={errors.name ? `${p}-name-err` : undefined}
          {...register("name")}
        />
        <FieldError id={`${p}-name-err`} message={errors.name?.message} />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${p}-phone`}>Mobile number</Label>
        <Input
          id={`${p}-phone`}
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="07700 900123"
          aria-invalid={!!errors.phone}
          aria-describedby={`${p}-phone-hint${errors.phone ? ` ${p}-phone-err` : ""}`}
          {...register("phone")}
        />
        <p id={`${p}-phone-hint`} className="text-xs text-muted-foreground">
          {normalised ? (
            <>
              Sent to HolidayTaxis as <span className="font-mono text-foreground">{formatPhone(normalised)}</span>
            </>
          ) : (
            "UK numbers get +44 automatically. Use +country code for other countries."
          )}
        </p>
        <FieldError id={`${p}-phone-err`} message={errors.phone?.message} />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Preferred contact</legend>
        <Controller
          control={control}
          name="preferredContact"
          render={({ field }) => (
            <RadioGroup value={field.value} onValueChange={field.onChange} className="grid grid-cols-2 gap-2">
              {CONTACT_METHODS.map((m) => (
                <Label
                  key={m}
                  htmlFor={`${p}-pref-${m}`}
                  className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 font-normal has-[[data-state=checked]]:border-primary lg:min-h-9"
                >
                  <RadioGroupItem id={`${p}-pref-${m}`} value={m} />
                  {CONTACT_LABEL[m]}
                </Label>
              ))}
            </RadioGroup>
          )}
        />
      </fieldset>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1.5 text-sm font-medium">Other contact methods</legend>
        <Controller
          control={control}
          name="contactMethods"
          render={({ field }) => (
            <div className="grid grid-cols-2 gap-2">
              {CONTACT_METHODS.map((m) => {
                const isPreferred = m === preferred;
                const checked = isPreferred || field.value.includes(m);
                const toggle = (on: boolean) =>
                  field.onChange(on ? [...new Set([...field.value, m])] : field.value.filter((x: ContactMethodValue) => x !== m));
                return (
                  <Label
                    key={m}
                    htmlFor={`${p}-cm-${m}`}
                    className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg border px-3 font-normal has-[:disabled]:cursor-default lg:min-h-9"
                  >
                    <Checkbox id={`${p}-cm-${m}`} checked={checked} disabled={isPreferred} onCheckedChange={(v) => toggle(v === true)} />
                    {CONTACT_LABEL[m]}
                  </Label>
                );
              })}
            </div>
          )}
        />
        <p className="text-xs text-muted-foreground">The preferred method is always included.</p>
      </fieldset>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${p}-licence`}>Licence number (optional)</Label>
        <Input
          id={`${p}-licence`}
          autoComplete="off"
          className="font-mono"
          aria-invalid={!!errors.licenseNumber}
          aria-describedby={errors.licenseNumber ? `${p}-licence-err` : undefined}
          {...register("licenseNumber")}
        />
        <FieldError id={`${p}-licence-err`} message={errors.licenseNumber?.message} />
      </div>

      {showActive ? (
        <Controller
          control={control}
          name="active"
          render={({ field }) => (
            <Label htmlFor={`${p}-active`} className="flex min-h-11 items-center justify-between gap-3 rounded-lg border px-3 font-normal lg:min-h-9">
              <span>
                Active <span className="text-muted-foreground">(can be assigned to jobs)</span>
              </span>
              <Switch id={`${p}-active`} checked={field.value} onCheckedChange={field.onChange} />
            </Label>
          )}
        />
      ) : null}
    </form>
  );
}
