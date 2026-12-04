import { createInterface, type Interface as ReadlineInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';
import { inspect } from 'node:util';
import { readFile } from 'node:fs/promises';
import { Level } from 'level';
import { Decoder } from 'cbor-x';

/** A JSON Schema fragment emitted by the Carmentis schema exporter. */
export interface JsonSchema {
    type?: string | string[];
    properties?: Record<string, JsonSchema>;
    items?: JsonSchema;
    oneOf?: JsonSchema[];
    anyOf?: JsonSchema[];
    allOf?: JsonSchema[];
    enum?: unknown[];
    const?: unknown;
    'x-carmentis-type'?: string;
    [key: string]: unknown;
}

export interface LevelDbTableSchema {
    name: string;
    id: number;
    key: JsonSchema;
    cborEncoding: boolean;
    value: JsonSchema | null;
}

export interface LevelDbShellOptions {
    /** Directory containing the LevelDB database. */
    path: string;
    /** JSON file produced by the Carmentis schema exporter. */
    schemaPath: string;
    /** Number of rows displayed by `show` and `search` when limit is omitted. */
    defaultLimit?: number;
}

type View = Uint8Array;
interface TableHandle {
    keys(): AsyncIterable<View>;
    iterator(): AsyncIterable<[View, View]>;
    get(key: View): Promise<View>;
}
type SearchOperator = '='; // Extend here when additional operators are introduced.

const HEX_RE = /^(?:[0-9a-f]{2})*$/i;
const DEFAULT_LIMIT = 100;

function normalizeTableName(name: string): string {
    return name.replace(/_/g, '').toLocaleLowerCase('en-US');
}

function toHex(bytes: Uint8Array, withPrefix = false): string {
    return (
        bytes.length ?
            (withPrefix ? '0x' : '') +
            Buffer.from(bytes).toString('hex')
        :
            ''
    );
}

function fromHex(value: string, label: string): Uint8Array {
    const normalized = value.startsWith('0x') ? value.slice(2) : value;
    if (!HEX_RE.test(normalized)) {
        throw new Error(`${label} must be an even-length hexadecimal string`);
    }
    return Uint8Array.from(Buffer.from(normalized, 'hex'));
}

function isUint8ArraySchema(schema: JsonSchema | null | undefined): boolean {
    return schema?.['x-carmentis-type'] === 'uint8array';
}

function decodeSchemaValue(value: unknown, schema: JsonSchema | null | undefined): unknown {
    if (value instanceof Uint8Array) {
        return isUint8ArraySchema(schema) ? toHex(value) : value;
    }
    if (Array.isArray(value)) {
        const itemSchema = schema?.items;
        return value.map((item) => decodeSchemaValue(item, itemSchema));
    }
    if (value && typeof value === 'object') {
        const properties = schema?.properties;
        return Object.fromEntries(Object.entries(value).map(([key, child]) => [
            key,
            decodeSchemaValue(child, properties?.[key] ?? findVariantPropertySchema(schema, key)),
        ]));
    }
    return value;
}

function findVariantPropertySchema(schema: JsonSchema | null | undefined, property: string): JsonSchema | undefined {
    for (const variant of [...(schema?.oneOf ?? []), ...(schema?.anyOf ?? []), ...(schema?.allOf ?? [])]) {
        const found = variant.properties?.[property];
        if (found) return found;
    }
    return undefined;
}

function schemaAtPath(schema: JsonSchema | null | undefined, path: string[]): JsonSchema | undefined {
    let current: JsonSchema | undefined = schema ?? undefined;
    for (const segment of path) {
        if (!current) return undefined;
        if (segment === '[]' || /^\d+$/.test(segment)) {
            current = current.items;
            continue;
        }
        let next = current.properties?.[segment] ?? findVariantPropertySchema(current, segment);
        if (!next) {
            const variants = [...(current.oneOf ?? []), ...(current.anyOf ?? []), ...(current.allOf ?? [])];
            for (const variant of variants) {
                next = variant.properties?.[segment];
                if (next) break;
            }
        }
        current = next;
    }
    return current;
}

function collectSchemaPaths(schema: JsonSchema | null, prefix = '', depth = 0): string[] {
    if (!schema || depth > 12) return [];
    const paths: string[] = [];
    const variants = [...(schema.oneOf ?? []), ...(schema.anyOf ?? []), ...(schema.allOf ?? [])];
    const properties = new Map<string, JsonSchema>();
    for (const [name, child] of Object.entries(schema.properties ?? {})) properties.set(name, child);
    for (const variant of variants) {
        for (const [name, child] of Object.entries(variant.properties ?? {})) {
            if (!properties.has(name)) properties.set(name, child);
        }
    }
    for (const [name, child] of properties) {
        const path = prefix ? `${prefix}.${name}` : name;
        paths.push(path, ...collectSchemaPaths(child, path, depth + 1));
    }
    if (schema.items) paths.push(...collectSchemaPaths(schema.items, `${prefix}[]`, depth + 1));
    return paths;
}

function parseScalar(raw: string, schema?: JsonSchema): unknown {
    if (isUint8ArraySchema(schema)) return fromHex(raw, 'Value');
    // Preserve strings such as `true` and `123` as strings when the schema says string.
    if (schema?.type === 'string') return raw;
    try {
        return JSON.parse(raw) as unknown;
    } catch {
        return raw;
    }
}

function getPathValues(value: unknown, path: string[]): unknown[] {
    let currentValues = [value];
    for (const segment of path) {
        const nextValues: unknown[] = [];
        for (const current of currentValues) {
            if (segment === '[]' && Array.isArray(current)) nextValues.push(...current);
            else if (Array.isArray(current) && /^\d+$/.test(segment)) nextValues.push(current[Number(segment)]);
            else if (current && typeof current === 'object') nextValues.push((current as Record<string, unknown>)[segment]);
        }
        currentValues = nextValues;
    }
    return currentValues;
}

function valuesEqual(left: unknown, right: unknown): boolean {
    if (left instanceof Uint8Array && right instanceof Uint8Array) {
        return Buffer.from(left).equals(Buffer.from(right));
    }
    if (left instanceof Uint8Array && typeof right === 'string') return toHex(left) === right.toLowerCase().replace(/^0x/, '');
    if (right instanceof Uint8Array && typeof left === 'string') return toHex(right) === left.toLowerCase().replace(/^0x/, '');
    if (left !== null && right !== null && typeof left === 'object' && typeof right === 'object') {
        return JSON.stringify(left) === JSON.stringify(right);
    }
    return Object.is(left, right);
}

/** Tokenizer supporting single/double quoted arguments and backslash escaping. */
function tokenize(line: string): string[] {
    const tokens: string[] = [];
    let token = '';
    let quote: '"' | "'" | undefined;
    let escaped = false;
    let active = false;
    for (const char of line) {
        if (escaped) { token += char; escaped = false; active = true; continue; }
        if (char === '\\') { escaped = true; active = true; continue; }
        if (quote) {
            if (char === quote) quote = undefined;
            else token += char;
            active = true;
            continue;
        }
        if (char === '"' || char === "'") { quote = char; active = true; continue; }
        if (/\s/.test(char)) {
            if (active) { tokens.push(token); token = ''; active = false; }
        } else { token += char; active = true; }
    }
    if (escaped) token += '\\';
    if (quote) throw new Error('Unclosed quote');
    if (active) tokens.push(token);
    return tokens;
}

function parseLimit(tokens: string[], defaultLimit: number): number {
    const token = tokens.find((item) => item.toLowerCase().startsWith('limit='));
    if (!token) return defaultLimit;
    const value = Number(token.slice(token.indexOf('=') + 1));
    if (!Number.isSafeInteger(value) || value < 0) throw new Error('limit must be a non-negative integer');
    return value;
}

function parseSearchExpression(expression: string): { path: string[]; operator: SearchOperator; rawValue: string } {
    const separator = expression.indexOf('=');
    if (separator <= 0) throw new Error('Expected <path>=<value>');
    const pathText = expression.slice(0, separator).trim();
    const rawValue = expression.slice(separator + 1).trim();
    if (!pathText || !rawValue) throw new Error('Expected a non-empty path and value in <path>=<value>');
    const path = pathText.replace(/\[(\d+)\]/g, '.$1').split('.').filter(Boolean);
    if (!path.length) throw new Error('Invalid JSON path');
    return { path, operator: '=', rawValue };
}

function formatRecord(key: Uint8Array, value: unknown): string {
    return `key: ${toHex(key, true)}\n${inspect(value, { colors: stdout.isTTY, depth: null, compact: false, maxArrayLength: null, maxStringLength: null })}`;
}

export class LevelDbShell {
    private readonly db: Level<View, View>;
    private readonly tables = new Map<string, { schema: LevelDbTableSchema; handle: TableHandle }>();
    private readonly decoder = new Decoder({ tagUint8Array: false });
    private readonly defaultLimit: number;
    private rl?: ReadlineInterface;
    private interrupted = false;
    private closed = false;

    private constructor(db: Level<View, View>, schemas: LevelDbTableSchema[], defaultLimit: number) {
        this.db = db;
        this.defaultLimit = defaultLimit;
        for (const schema of schemas) {
            if (!Number.isInteger(schema.id) || schema.id < 0 || schema.id > 0xff) {
                throw new Error(`Invalid table id for ${schema.name}: ${schema.id}`);
            }
            const key = normalizeTableName(schema.name);
            if (this.tables.has(key)) throw new Error(`Duplicate table name: ${schema.name}`);
            const prefix = schema.id.toString(16).padStart(2, '0').toUpperCase();
            const handle = db.sublevel(prefix, { keyEncoding: 'view', valueEncoding: 'view' }) as unknown as TableHandle;
            this.tables.set(key, { schema, handle });
        }
    }

    static async open(options: LevelDbShellOptions): Promise<LevelDbShell> {
        const parsed = JSON.parse(await readFile(options.schemaPath, 'utf8')) as LevelDbTableSchema[];
        if (!Array.isArray(parsed)) throw new Error('The schema file must contain an array of table definitions');
        const db = new Level<View, View>(options.path, {
            keyEncoding: 'view',
            valueEncoding: 'view',
            createIfMissing: false,
        });
        try {
            await db.open();
            return new LevelDbShell(db, parsed, options.defaultLimit ?? DEFAULT_LIMIT);
        } catch (error) {
            await db.close().catch(() => undefined);
            throw error;
        }
    }

    /** Start the interactive shell. Resolves when the user enters exit/quit or closes stdin. */
    async run(): Promise<void> {
        if (this.closed) throw new Error('The shell is already closed');
        const completer = (line: string): [string[], string] => this.complete(line);
        this.rl = createInterface({ input: stdin, output: stdout, completer, terminal: Boolean(stdin.isTTY && stdout.isTTY) });
        this.rl.on('SIGINT', () => {
            // Ctrl+C during a scan cancels that command; at the prompt it simply redraws it.
            this.interrupted = true;
            stdout.write('\nInterrupt requested.\n');
        });
        try {
            stdout.write('LevelDB read-only shell. Type "help" for commands.\n');
            while (!this.closed) {
                let line: string;
                try {
                    line = await this.rl.question('leveldb> ');
                } catch {
                    break; // stdin closed (Ctrl+D)
                }
                if (!line.trim()) continue;
                this.interrupted = false;
                try {
                    const shouldExit = await this.execute(line);
                    if (shouldExit) break;
                } catch (error) {
                    stdout.write(`Error: ${error instanceof Error ? error.message : String(error)}\n`);
                }
            }
        } finally {
            this.rl.close();
            this.rl = undefined;
            await this.close();
        }
    }

    /** Close the underlying LevelDB instance. Safe to call more than once. */
    async close(): Promise<void> {
        if (this.closed) return;
        this.closed = true;
        await this.db.close();
    }

    private resolveTable(name: string): { schema: LevelDbTableSchema; handle: TableHandle } {
        const table = this.tables.get(normalizeTableName(name));
        if (!table) throw new Error(`Unknown table "${name}". Use "tables" to list available tables.`);
        return table;
    }

    private decodeValue(schema: LevelDbTableSchema, bytes: Uint8Array): unknown {
        if (!schema.cborEncoding) return toHex(bytes, true);
        const decoded = this.decoder.decode(bytes) as unknown;
        return decodeSchemaValue(decoded, schema.value);
    }

    private async execute(line: string): Promise<boolean> {
        const args = tokenize(line);
        const command = args.shift()?.toLowerCase();
        if (!command) return false;
        switch (command) {
            case 'exit': case 'quit': return true;
            case 'help': this.printHelp(); return false;
            case 'tables': this.printTables(); return false;
            case 'count': {
                if (args.length !== 1) throw new Error('Usage: count <table>');
                const { handle } = this.resolveTable(args[0]);
                let count = 0;
                for await (const _ of handle.keys()) count++;
                stdout.write(`${count}\n`);
                return false;
            }
            case 'show': {
                if (args.length < 1) throw new Error('Usage: show <table> [limit=<max>]');
                const { schema, handle } = this.resolveTable(args.shift()!);
                const limit = parseLimit(args, this.defaultLimit);
                let count = 0;
                if (limit === 0) { stdout.write('0 record(s) displayed.\n'); return false; }
                for await (const [key, value] of handle.iterator()) {
                    stdout.write(`${formatRecord(key, this.decodeValue(schema, value))}\n\n`);
                    if (++count >= limit) break;
                }
                stdout.write(`${count} record(s) displayed.\n`);
                return false;
            }
            case 'get': {
                if (args.length !== 2) throw new Error('Usage: get <table> <key_value>');
                const { schema, handle } = this.resolveTable(args[0]);
                const key = isUint8ArraySchema(schema.key)
                    ? fromHex(args[1], 'Key')
                    : new TextEncoder().encode(args[1]);
                try {
                    const value = await handle.get(key);
                    stdout.write(`${formatRecord(key, this.decodeValue(schema, value))}\n`);
                } catch (error) {
                    if ((error as { code?: string }).code === 'LEVEL_NOT_FOUND') stdout.write('Record not found.\n');
                    else throw error;
                }
                return false;
            }
            case 'search': {
                if (args.length < 2) throw new Error('Usage: search <table> <path>=<value> [limit=<max>]');
                const { schema, handle } = this.resolveTable(args.shift()!);
                const expression = args.find((item) => !item.toLowerCase().startsWith('limit='));
                if (!expression) throw new Error('Usage: search <table> <path>=<value> [limit=<max>]');
                const limit = parseLimit(args, this.defaultLimit);
                if (!schema.cborEncoding) throw new Error('search is only available for CBOR-encoded tables');
                if (limit === 0) { stdout.write('0 match(es), 0 record(s) scanned.\n'); return false; }
                const { path, operator, rawValue } = parseSearchExpression(expression);
                const fieldSchema = schemaAtPath(schema.value, path);
                const expected = parseScalar(rawValue, fieldSchema);
                let scanned = 0;
                let matched = 0;
                for await (const [key, bytes] of handle.iterator()) {
                    if (this.interrupted) break;
                    scanned++;
                    const decoded = schema.cborEncoding ? this.decoder.decode(bytes) as unknown : undefined;
                    if (!schema.cborEncoding) continue;
                    const actualValues = getPathValues(decoded, path);
                    const equal = operator === '=' && actualValues.some((actual) => valuesEqual(actual, expected));
                    if (equal) {
                        stdout.write(`${formatRecord(key, decodeSchemaValue(decoded, schema.value))}\n\n`);
                        matched++;
                        if (matched >= limit) break;
                    }
                }
                stdout.write(`${matched} match(es), ${scanned} record(s) scanned${this.interrupted ? ' (interrupted)' : ''}.\n`);
                this.interrupted = false;
                return false;
            }
            default: throw new Error(`Unknown command "${command}". Type "help" for commands.`);
        }
    }

    private printTables(): void {
        for (const { schema } of [...this.tables.values()].sort((a, b) => a.schema.id - b.schema.id)) {
            stdout.write(`${schema.name.padEnd(32)} id=${schema.id.toString().padStart(3)}  ${schema.cborEncoding ? 'CBOR' : 'RAW '}  ${schema.value ? 'schema' : 'no schema'}\n`);
        }
    }

    private printHelp(): void {
        stdout.write([
            'Commands:',
            '  tables                              List tables',
            '  count <table>                       Count records in a table',
            `  show <table> [limit=<max>]           Display records (default: ${this.defaultLimit})`,
            '  get <table> <key_value>              Get one record (byte-array keys are hexadecimal)',
            `  search <table> <path>=<value> [limit=<max>]  Filter CBOR values (default: ${this.defaultLimit})`,
            '  help                                Show this help',
            '  exit | quit                         Close the shell',
            '',
            'Hints:',
            '  - Table names are case-insensitive; SNAKE_CASE and TitleCase are accepted.',
            '  - Values in search expressions are parsed as JSON when possible; quote strings containing spaces.',
            '  - uint8array fields are displayed and searched as hexadecimal strings.',
            '  - Ctrl+C interrupts a running search without leaving the shell.',
        ].join('\n') + '\n');
    }

    private complete(line: string): [string[], string] {
        const trimmed = line.trimStart();
        const parts = trimmed.split(/\s+/);
        const current = parts[parts.length - 1] ?? '';
        let candidates: string[] = [];
        if (parts.length <= 1) {
            candidates = ['tables', 'count', 'show', 'get', 'search', 'help', 'exit', 'quit'];
        } else {
            const command = parts[0].toLowerCase();
            if (['count', 'show', 'get', 'search'].includes(command) && parts.length === 2) {
                candidates = [...this.tables.values()].map(({ schema }) => schema.name);
            } else if (command === 'search' && parts.length >= 3) {
                const table = this.tables.get(normalizeTableName(parts[1]));
                if (table?.schema.value) {
                    const expression = current.split('=')[0];
                    candidates = collectSchemaPaths(table.schema.value).map((path) => `${path}=`);
                    candidates = candidates.filter((candidate) => candidate.startsWith(expression));
                }
            }
        }
        const hits = candidates.filter((candidate) => candidate.toLowerCase().startsWith(current.toLowerCase()));
        // If a search path has already been typed, complete the right-hand side as an empty value.
        if (parts[0]?.toLowerCase() === 'search' && parts.length >= 3 && current.includes('=')) {
            return [[current], line];
        }
        return [hits, current];
    }
}

/** Convenience entry point for a CLI command handler. */
export async function runLevelDbShell(options: LevelDbShellOptions): Promise<void> {
    const shell = await LevelDbShell.open(options);
    await shell.run();
}
