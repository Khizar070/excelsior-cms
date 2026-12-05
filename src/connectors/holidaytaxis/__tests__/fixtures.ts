// Test fixtures taken straight from the JSON examples in docs/openapi/holidaytaxis-2026-A.yaml,
// so the tests follow the spec if it is updated.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "yaml";

interface Spec {
  components: {
    examples: Record<string, { value: unknown }>;
    responses: Record<string, { content: Record<string, { examples: Record<string, { value: unknown }> }> }>;
  };
}

const spec = parse(
  readFileSync(resolve(__dirname, "../../../../docs/openapi/holidaytaxis-2026-A.yaml"), "utf8"),
) as Spec;

const clone = <T>(v: T): T => structuredClone(v);

/** Booking examples by booking type. Note the spec names them from the passenger's view. */
export const bookingExample = {
  arrival: () => clone(spec.components.examples["booking-single-outbound"].value),
  departure: () => clone(spec.components.examples["booking-single-inbound"].value),
  returnTransfer: () => clone(spec.components.examples["booking-single-return"].value),
  tailormade: () => clone(spec.components.examples["booking-single-tailormade"].value),
};

export const lastActionSearchExample = () =>
  clone(
    spec.components.responses["successful-last-action-search-response"].content["application/json"].examples[
      "Successful Response"
    ].value,
  );

export const notesExample = () =>
  clone(
    spec.components.responses["successful-booking-note-response"].content["application/json"].examples[
      "Multiple notes"
    ].value,
  );
