"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { vehicleFormSchema, type VehicleFormValues } from "@/modules/dispatch/schemas";
import { saveVehicleAction as saveVehicleActionServer } from "./actions";
import { withSession } from "@/lib/auth/with-session";
import { FieldError } from "./driver-form";

// Session ended: the wrapper loads /login (Server Actions never redirect; see src/lib/auth/unauthorised.ts).
const saveVehicleAction = withSession(saveVehicleActionServer);

export const EMPTY_VEHICLE: VehicleFormValues = {
  make: "",
  model: "",
  colour: "",
  registration: "",
  seats: "",
  description: "",
  active: true,
};

export interface SavedVehicle {
  id: string;
  values: VehicleFormValues;
}

/** Vehicle form (docs/08-screens.md section 8). The caller renders the submit button with `form={formId}`. */
export function VehicleForm({
  formId,
  vehicleId,
  initial,
  onSaved,
  onError,
  onBusyChange,
  showActive = true,
}: {
  formId: string;
  vehicleId: string | null;
  initial: VehicleFormValues;
  onSaved: (v: SavedVehicle, message: string) => void;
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
  } = useForm<VehicleFormValues>({
    resolver: zodResolver(vehicleFormSchema, undefined, { raw: true }),
    defaultValues: initial,
  });

  async function submit(values: VehicleFormValues) {
    onBusyChange?.(true);
    try {
      const r = await saveVehicleAction({ id: vehicleId, values });
      if (!r.ok) {
        for (const [k, m] of Object.entries(r.fieldErrors ?? {})) setError(k as keyof VehicleFormValues, { message: m });
        onError(r.message);
        return;
      }
      onSaved({ id: r.id ?? vehicleId ?? "", values }, r.message);
    } catch {
      onError("Could not reach the server. Check the connection and try again.");
    } finally {
      onBusyChange?.(false);
    }
  }

  const p = formId;
  const field = (name: "make" | "model" | "colour" | "description", label: string, extra?: string) => (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={`${p}-${name}`}>{label}</Label>
      <Input
        id={`${p}-${name}`}
        autoComplete="off"
        aria-invalid={!!errors[name]}
        aria-describedby={errors[name] ? `${p}-${name}-err` : undefined}
        placeholder={extra}
        {...register(name)}
      />
      <FieldError id={`${p}-${name}-err`} message={errors[name]?.message} />
    </div>
  );

  return (
    <form id={formId} onSubmit={handleSubmit(submit)} className="flex flex-col gap-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${p}-registration`}>Registration</Label>
          <Input
            id={`${p}-registration`}
            autoComplete="off"
            autoCapitalize="characters"
            className="font-mono uppercase"
            placeholder="LD24 XKE"
            aria-invalid={!!errors.registration}
            aria-describedby={errors.registration ? `${p}-registration-err` : undefined}
            {...register("registration")}
          />
          <FieldError id={`${p}-registration-err`} message={errors.registration?.message} />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${p}-seats`}>Passenger seats</Label>
          <Input
            id={`${p}-seats`}
            inputMode="numeric"
            autoComplete="off"
            aria-invalid={!!errors.seats}
            aria-describedby={errors.seats ? `${p}-seats-err` : undefined}
            {...register("seats")}
          />
          <FieldError id={`${p}-seats-err`} message={errors.seats?.message} />
        </div>
        {field("make", "Make", "Mercedes-Benz")}
        {field("model", "Model", "E-Class")}
        {field("colour", "Colour (in English)", "Black")}
      </div>
      {field("description", "Description (in English, optional)", "Executive saloon")}
      <p className="-mt-2 text-xs text-muted-foreground">Make, model, colour, plate and description are shown to the passenger by HolidayTaxis.</p>

      {showActive ? (
        <Controller
          control={control}
          name="active"
          render={({ field: f }) => (
            <Label htmlFor={`${p}-active`} className="flex min-h-11 items-center justify-between gap-3 rounded-lg border px-3 font-normal lg:min-h-9">
              <span>
                Active <span className="text-muted-foreground">(can be assigned to jobs)</span>
              </span>
              <Switch id={`${p}-active`} checked={f.value} onCheckedChange={f.onChange} />
            </Label>
          )}
        />
      ) : null}
    </form>
  );
}
