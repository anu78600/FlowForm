/**
 * Generates src/types/database.ts from the migrations, without a Supabase project
 * or Docker: it applies every migration to an in-process PostgreSQL (PGlite) and
 * reads the catalog. The output follows the shape of `supabase gen types
 * typescript`, so the official generator can replace it once a project is linked
 * (`npm run db:types`).
 *
 * Usage: npm run db:types:offline
 */
import { writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import { createTestDatabase } from "../tests/db/harness.mts"

const root = join(dirname(fileURLToPath(import.meta.url)), "..")
const outFile = join(root, "src", "types", "database.ts")

interface ColumnRow {
  table_name: string
  relkind: "r" | "v"
  column_name: string
  type_name: string
  type_kind: string
  type_category: string
  elem_type_name: string | null
  elem_type_kind: string | null
  nullable: boolean
  has_default: boolean
  identity: string
  generated: string
}

interface RelationshipRow {
  name: string
  table_name: string
  ref_table: string
  columns: string[]
  ref_columns: string[]
  one_to_one: boolean
}

interface FunctionRow {
  name: string
  arg_names: string[] | null
  arg_types: string[]
  arg_defaults: number
  return_type: string
  returns_set: boolean
}

const db = await createTestDatabase()

const { rows: enumRows } = await db.query<{ name: string; labels: string[] }>(`
  select t.typname as name, array_agg(e.enumlabel order by e.enumsortorder) as labels
  from pg_type t
  join pg_enum e on e.enumtypid = t.oid
  join pg_namespace n on n.oid = t.typnamespace
  where n.nspname = 'public'
  group by t.typname
  order by t.typname`)

const { rows: columns } = await db.query<ColumnRow>(`
  select c.relname as table_name, c.relkind::text as relkind, a.attname as column_name,
         t.typname as type_name, t.typtype::text as type_kind, t.typcategory::text as type_category,
         et.typname as elem_type_name, et.typtype::text as elem_type_kind,
         not a.attnotnull as nullable, a.atthasdef as has_default,
         a.attidentity::text as identity, a.attgenerated::text as generated
  from pg_attribute a
  join pg_class c on c.oid = a.attrelid
  join pg_namespace n on n.oid = c.relnamespace
  join pg_type t on t.oid = a.atttypid
  left join pg_type et on et.oid = t.typelem and t.typcategory = 'A'
  where n.nspname = 'public' and c.relkind in ('r', 'v') and a.attnum > 0 and not a.attisdropped
  order by c.relname, a.attnum`)

const { rows: relationships } = await db.query<RelationshipRow>(`
  select con.conname as name, rel.relname as table_name, frel.relname as ref_table,
         array(select a.attname from unnest(con.conkey) with ordinality k(attnum, ord)
               join pg_attribute a on a.attrelid = con.conrelid and a.attnum = k.attnum order by k.ord) as columns,
         array(select a.attname from unnest(con.confkey) with ordinality k(attnum, ord)
               join pg_attribute a on a.attrelid = con.confrelid and a.attnum = k.attnum order by k.ord) as ref_columns,
         exists (select 1 from pg_constraint u
                 where u.conrelid = con.conrelid and u.contype in ('p', 'u')
                   and u.conkey::int[] @> con.conkey::int[] and u.conkey::int[] <@ con.conkey::int[]) as one_to_one
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace n on n.oid = rel.relnamespace
  join pg_class frel on frel.oid = con.confrelid
  join pg_namespace fn on fn.oid = frel.relnamespace
  where con.contype = 'f' and n.nspname = 'public' and fn.nspname = 'public'
  order by rel.relname, con.conname`)

const { rows: functions } = await db.query<FunctionRow>(`
  select p.proname as name, p.proargnames as arg_names,
         array(select format_type(t, null) from unnest(p.proargtypes) as t) as arg_types,
         p.pronargdefaults::int as arg_defaults,
         format_type(p.prorettype, null) as return_type, p.proretset as returns_set
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prokind = 'f'
  order by p.proname`)

await db.close()

const enumNames = new Set(enumRows.map((e) => e.name))

function scalar(typeName: string, typeKind: string | null): string {
  if (typeKind === "e" && enumNames.has(typeName)) return `Database["public"]["Enums"]["${typeName}"]`
  switch (typeName) {
    case "bool":
      return "boolean"
    case "int2":
    case "int4":
    case "int8":
    case "float4":
    case "float8":
    case "numeric":
      return "number"
    case "json":
    case "jsonb":
      return "Json"
    case "text":
    case "varchar":
    case "bpchar":
    case "citext":
    case "uuid":
    case "date":
    case "time":
    case "timetz":
    case "timestamp":
    case "timestamptz":
    case "interval":
    case "inet":
    case "cidr":
    case "bytea":
      return "string"
    default:
      return "unknown"
  }
}

function columnType(c: ColumnRow): string {
  if (c.type_category === "A" && c.elem_type_name) return `${scalar(c.elem_type_name, c.elem_type_kind)}[]`
  return scalar(c.type_name, c.type_kind)
}

function functionType(sqlType: string): string {
  const name = sqlType.replace(/^public\./, "").replace(/\[\]$/, "")
  const isArray = sqlType.endsWith("[]")
  const map: Record<string, string> = {
    boolean: "bool",
    smallint: "int2",
    integer: "int4",
    bigint: "int8",
    real: "float4",
    "double precision": "float8",
    numeric: "numeric",
    text: "text",
    uuid: "uuid",
    jsonb: "jsonb",
    json: "json",
    inet: "inet",
    date: "date",
    "timestamp with time zone": "timestamptz",
  }
  const ts = enumNames.has(name) ? scalar(name, "e") : scalar(map[name] ?? name, null)
  return isArray ? `${ts}[]` : ts
}

const indent = (n: number) => "  ".repeat(n)
const tables = [...new Set(columns.map((c) => c.table_name))]
const lines: string[] = []

function emitRelation(name: string, kind: "r" | "v") {
  const cols = columns.filter((c) => c.table_name === name)
  lines.push(`${indent(3)}${name}: {`)
  lines.push(`${indent(4)}Row: {`)
  for (const c of cols) {
    const nullable = kind === "v" || c.nullable
    lines.push(`${indent(5)}${c.column_name}: ${columnType(c)}${nullable ? " | null" : ""}`)
  }
  lines.push(`${indent(4)}}`)
  if (kind === "r") {
    for (const variant of ["Insert", "Update"] as const) {
      lines.push(`${indent(4)}${variant}: {`)
      for (const c of cols) {
        if (c.identity === "a" || c.generated === "s") {
          lines.push(`${indent(5)}${c.column_name}?: never`)
          continue
        }
        const optional = variant === "Update" || c.nullable || c.has_default || c.identity === "d"
        lines.push(
          `${indent(5)}${c.column_name}${optional ? "?" : ""}: ${columnType(c)}${c.nullable ? " | null" : ""}`,
        )
      }
      lines.push(`${indent(4)}}`)
    }
  }
  const rels = relationships.filter((r) => r.table_name === name)
  if (rels.length === 0) {
    lines.push(`${indent(4)}Relationships: []`)
  } else {
    lines.push(`${indent(4)}Relationships: [`)
    for (const r of rels) {
      lines.push(`${indent(5)}{`)
      lines.push(`${indent(6)}foreignKeyName: "${r.name}"`)
      lines.push(`${indent(6)}columns: [${r.columns.map((c) => `"${c}"`).join(", ")}]`)
      lines.push(`${indent(6)}isOneToOne: ${r.one_to_one}`)
      lines.push(`${indent(6)}referencedRelation: "${r.ref_table}"`)
      lines.push(`${indent(6)}referencedColumns: [${r.ref_columns.map((c) => `"${c}"`).join(", ")}]`)
      lines.push(`${indent(5)}},`)
    }
    lines.push(`${indent(4)}]`)
  }
  lines.push(`${indent(3)}}`)
}

lines.push(
  "// Generated by scripts/generate-db-types.mts from supabase/migrations. Do not edit by hand.",
  "// Regenerate with `npm run db:types:offline` (no Supabase project needed), or with",
  "// `npm run db:types` (official Supabase generator) once a project is linked.",
  "",
  "export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]",
  "",
  "export type Database = {",
  `${indent(1)}public: {`,
  `${indent(2)}Tables: {`,
)
for (const t of tables.filter((t) => columns.find((c) => c.table_name === t)?.relkind === "r")) emitRelation(t, "r")
lines.push(`${indent(2)}}`, `${indent(2)}Views: {`)
for (const t of tables.filter((t) => columns.find((c) => c.table_name === t)?.relkind === "v")) emitRelation(t, "v")
lines.push(`${indent(2)}}`, `${indent(2)}Functions: {`)
for (const fn of functions) {
  const names = fn.arg_names ?? []
  const firstOptional = fn.arg_types.length - fn.arg_defaults
  lines.push(`${indent(3)}${fn.name}: {`)
  if (fn.arg_types.length === 0) {
    lines.push(`${indent(4)}Args: never`)
  } else {
    lines.push(`${indent(4)}Args: {`)
    fn.arg_types.forEach((type, i) => {
      lines.push(`${indent(5)}${names[i]}${i >= firstOptional ? "?" : ""}: ${functionType(type)}`)
    })
    lines.push(`${indent(4)}}`)
  }
  const returns = fn.return_type === "void" ? "undefined" : functionType(fn.return_type)
  lines.push(`${indent(4)}Returns: ${fn.returns_set ? `${returns}[]` : returns}`)
  lines.push(`${indent(3)}}`)
}
lines.push(`${indent(2)}}`, `${indent(2)}Enums: {`)
for (const e of enumRows) {
  lines.push(`${indent(3)}${e.name}: ${e.labels.map((l) => `"${l}"`).join(" | ")}`)
}
lines.push(
  `${indent(2)}}`,
  `${indent(2)}CompositeTypes: {`,
  `${indent(3)}[_ in never]: never`,
  `${indent(2)}}`,
  `${indent(1)}}`,
  "}",
  "",
  'type PublicSchema = Database["public"]',
  "",
  'export type Tables<T extends keyof PublicSchema["Tables"] | keyof PublicSchema["Views"]> =',
  '  (PublicSchema["Tables"] & PublicSchema["Views"])[T] extends { Row: infer R } ? R : never',
  "",
  'export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]',
  "",
  'export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]',
  "",
  'export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T]',
  "",
  "export const Constants = {",
  `${indent(1)}public: {`,
  `${indent(2)}Enums: {`,
)
for (const e of enumRows) {
  lines.push(`${indent(3)}${e.name}: [${e.labels.map((l) => `"${l}"`).join(", ")}],`)
}
lines.push(`${indent(2)}},`, `${indent(1)}},`, "} as const", "")

writeFileSync(outFile, lines.join("\n"))
console.log(`Wrote ${outFile} (${tables.length} tables and views, ${functions.length} functions, ${enumRows.length} enums)`)
