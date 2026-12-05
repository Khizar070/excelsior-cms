// Field-level diff between two versions of a booking payload (for the Amended view).
// Partner-agnostic: works on any JSON. Paths look like "arrival.pickup.flightnumber" or
// "arrival.optionalextras[0].quantity".

export type ChangeKind = "added" | "removed" | "changed";

export interface FieldChange {
  path: string;
  kind: ChangeKind;
  before: unknown;
  after: unknown;
}

export interface DiffOptions {
  /** Paths (or path prefixes) to skip, e.g. ["notes"]. */
  ignore?: string[];
  /** Treat "" and null as the same value, and absent as empty (default true: partners mix them). */
  emptyAsNull?: boolean;
}

type Leaf = string | number | boolean | null;

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function flatten(value: unknown, prefix: string, out: Map<string, Leaf | "[]" | "{}">) {
  if (Array.isArray(value)) {
    if (value.length === 0 && prefix) out.set(prefix, "[]");
    value.forEach((item, i) => flatten(item, `${prefix}[${i}]`, out));
  } else if (isPlainObject(value)) {
    const keys = Object.keys(value);
    if (keys.length === 0 && prefix) out.set(prefix, "{}");
    for (const k of keys) flatten(value[k], prefix ? `${prefix}.${k}` : k, out);
  } else if (prefix) {
    out.set(prefix, (value === undefined ? null : value) as Leaf);
  }
}

function isIgnored(path: string, ignore: string[]) {
  return ignore.some((p) => path === p || path.startsWith(`${p}.`) || path.startsWith(`${p}[`));
}

export function diffJson(before: unknown, after: unknown, options: DiffOptions = {}): FieldChange[] {
  const { ignore = [], emptyAsNull = true } = options;
  const norm = (v: unknown) => (emptyAsNull && (v === "" || v === undefined) ? null : v);
  const isEmpty = (v: unknown) => emptyAsNull && (v === null || v === "" || v === "[]" || v === "{}");

  const a = new Map<string, Leaf | "[]" | "{}">();
  const b = new Map<string, Leaf | "[]" | "{}">();
  flatten(before, "", a);
  flatten(after, "", b);

  const changes: FieldChange[] = [];
  const paths = [...a.keys(), ...[...b.keys()].filter((k) => !a.has(k))];

  for (const path of paths) {
    if (isIgnored(path, ignore)) continue;
    const inA = a.has(path);
    const inB = b.has(path);
    const va = a.get(path);
    const vb = b.get(path);

    if (inA && inB) {
      if (norm(va) !== norm(vb)) changes.push({ path, kind: "changed", before: va, after: vb });
    } else if (inA) {
      if (!isEmpty(va)) changes.push({ path, kind: "removed", before: va, after: null });
    } else if (!isEmpty(vb)) {
      changes.push({ path, kind: "added", before: null, after: vb });
    }
  }
  return changes;
}
