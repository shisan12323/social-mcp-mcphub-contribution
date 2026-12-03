import { defineCommand } from "citty";
import pc from "picocolors";
import type { RegistryServer } from "../clients/types.js";
import { listAllServers } from "../core/registry-loader.js";
import { logger } from "../utils/logger.js";
import { parseCategoryOrder, parseMinCount } from "./categories-command.js";
import {
	escapeListMdCell,
	isNoEnvFlag,
	parseCsvFilter,
	parsePositiveLimit,
	writeListOutputFile,
} from "./list-command.js";

export type TransportSortField = "count" | "name" | "verified" | "noenv";
export type TransportOrder = "asc" | "desc";

export interface TransportSummary {
	transport: string;
	total: number;
	verified: number;
	noEnv: number;
	categories: string[];
	tags: string[];
	servers: string[];
}

export interface TransportFilterOptions {
	transport?: string;
	category?: string;
	sort?: TransportSortField;
	order?: TransportOrder;
	limit?: number;
	minCount?: number;
	excludeTransport?: string;
	verifiedOnly?: boolean;
}

/**
 * Infers the effective MCP transport protocol (`stdio`, `http`, or `sse`) for a registry server entry.
 */
export function resolveServerTransport(server: RegistryServer): string {
	const explicit = server.config.type?.trim().toLowerCase();
	if (explicit) return explicit;
	if (server.config.url?.trim()) {
		return server.config.url.toLowerCase().includes("sse") ? "sse" : "http";
	}
	return "stdio";
}

/**
 * Parses `--sort` for `mcphub transports` (`count`, `name`, `verified`, or `noenv`).
 */
export function parseTransportSort(raw: string | undefined): TransportSortField {
	if (raw === undefined || raw.trim() === "") return "count";
	const normalized = raw.trim().toLowerCase();
	if (
		normalized === "count" ||
		normalized === "name" ||
		normalized === "verified" ||
		normalized === "noenv"
	) {
		return normalized;
	}
	throw new Error(`Invalid --sort value: ${raw}. Expected count, name, verified, or noenv.`);
}

/**
 * Aggregates server counts, verification tallies, zero-secret counts, categories, and tags grouped by transport.
 */
export function summarizeTransports(servers: RegistryServer[]): TransportSummary[] {
	const groups = new Map<
		string,
		{
			total: number;
			verified: number;
			noEnv: number;
			categories: Set<string>;
			tags: Set<string>;
			servers: Set<string>;
		}
	>();

	for (const server of servers) {
		const transport = resolveServerTransport(server);
		let entry = groups.get(transport);
		if (!entry) {
			entry = {
				total: 0,
				verified: 0,
				noEnv: 0,
				categories: new Set<string>(),
				tags: new Set<string>(),
				servers: new Set<string>(),
			};
			groups.set(transport, entry);
		}
		entry.total += 1;
		if (server.verified) entry.verified += 1;
		if (Object.keys(server.config.env ?? {}).length === 0) entry.noEnv += 1;
		entry.categories.add(server.category || "other");
		for (const tag of server.tags ?? []) {
			const normalizedTag = tag.trim().toLowerCase();
			if (normalizedTag) entry.tags.add(normalizedTag);
		}
		entry.servers.add(server.name);
	}

	return Array.from(groups.entries())
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([transport, info]) => ({
			transport,
			total: info.total,
			verified: info.verified,
			noEnv: info.noEnv,
			categories: Array.from(info.categories).sort((a, b) => a.localeCompare(b)),
			tags: Array.from(info.tags).sort((a, b) => a.localeCompare(b)),
			servers: Array.from(info.servers).sort((a, b) => a.localeCompare(b)),
		}));
}

/**
 * Filters and sorts transport summaries by transport name, category, exclusions, minimum count, verified flag, sort field, and limit.
 */
export function filterAndSortTransports(
	transports: TransportSummary[],
	opts: TransportFilterOptions = {},
): TransportSummary[] {
	const excluded = new Set(parseCsvFilter(opts.excludeTransport));
	const categories = new Set(parseCsvFilter(opts.category));
	const wanted = new Set(parseCsvFilter(opts.transport));

	let items = transports.filter((item) => {
		if (excluded.size > 0 && excluded.has(item.transport.toLowerCase())) {
			return false;
		}
		if (wanted.size > 0 && !wanted.has(item.transport.toLowerCase())) {
			return false;
		}
		if (opts.verifiedOnly && item.verified === 0) {
			return false;
		}
		if (opts.minCount !== undefined && item.total < opts.minCount) {
			return false;
		}
		if (categories.size > 0 && !item.categories.some((cat) => categories.has(cat.toLowerCase()))) {
			return false;
		}
		return true;
	});

	const sortBy = opts.sort ?? "count";
	const asc = opts.order ? opts.order === "asc" : sortBy === "name";
	items = [...items].sort((a, b) => {
		if (sortBy === "count") {
			const diff = asc ? a.total - b.total : b.total - a.total;
			return diff || b.verified - a.verified || a.transport.localeCompare(b.transport);
		}
		if (sortBy === "verified") {
			const verDiff = asc ? a.verified - b.verified : b.verified - a.verified;
			return verDiff || b.total - a.total || a.transport.localeCompare(b.transport);
		}
		if (sortBy === "noenv") {
			const envDiff = asc ? a.noEnv - b.noEnv : b.noEnv - a.noEnv;
			return envDiff || b.total - a.total || a.transport.localeCompare(b.transport);
		}
		return asc ? a.transport.localeCompare(b.transport) : b.transport.localeCompare(a.transport);
	});

	if (opts.limit !== undefined) {
		return items.slice(0, opts.limit);
	}
	return items;
}

/**
 * Formats transport summaries as a GitHub-Flavored Markdown report.
 */
export function formatTransportsMarkdown(
	transports: TransportSummary[],
	options: { summaryOnly?: boolean } = {},
): string {
	const totalEntries = transports.reduce((sum, t) => sum + t.total, 0);
	const totalVerified = transports.reduce((sum, t) => sum + t.verified, 0);
	const totalNoEnv = transports.reduce((sum, t) => sum + t.noEnv, 0);
	const lines: string[] = [
		"## MCPHub Registry Transports",
		"",
		`- **Transports:** \`${transports.length}\``,
		`- **Total Entries:** \`${totalEntries}\``,
		`- **Verified Entries:** \`${totalVerified}\``,
		`- **No-Env Entries:** \`${totalNoEnv}\``,
		"",
	];

	if (options.summaryOnly) {
		return `${lines.join("\n")}\n`;
	}

	if (transports.length === 0) {
		lines.push("_No transports matched the specified filters._", "");
		return `${lines.join("\n")}\n`;
	}

	lines.push("| Transport | Servers | Verified | No-Env | Categories |", "|---|---|---|---|---|");
	for (const item of transports) {
		const cats = item.categories.join(", ");
		lines.push(
			`| \`${escapeListMdCell(item.transport)}\` | \`${item.total}\` | \`${item.verified}\` | \`${item.noEnv}\` | ${escapeListMdCell(cats)} |`,
		);
	}
	lines.push("");
	return `${lines.join("\n")}\n`;
}

export const transportsCommand = defineCommand({
	meta: {
		name: "transports",
		description: "Summarize and filter MCP registry transport protocols (stdio, http, sse)",
	},
	args: {
		transport: {
			type: "string",
			alias: "t",
			description: "Filter by comma-separated transports (e.g. stdio,http,sse)",
		},
		category: {
			type: "string",
			alias: "c",
			description: "Filter by comma-separated categories",
		},
		verified: {
			type: "boolean",
			description: "Count only verified registry servers",
			default: false,
		},
		"no-env": {
			type: "boolean",
			description: "Count only servers without required environment variables",
			default: false,
		},
		"min-count": {
			type: "string",
			description: "Include only transports with at least N servers",
		},
		exclude: {
			type: "string",
			description: "Comma-separated transport names to exclude",
		},
		sort: {
			type: "string",
			description: "Sort transports by: count, name, verified, noenv (default: count)",
		},
		order: {
			type: "string",
			description: "Sort direction: asc or desc (default: asc for name, desc for numeric fields)",
		},
		limit: {
			type: "string",
			alias: "n",
			description: "Limit maximum number of transports displayed",
		},
		json: {
			type: "boolean",
			description: "Output results as JSON",
			default: false,
		},
		markdown: {
			type: "boolean",
			description: "Output Markdown transports report",
			default: false,
		},
		"summary-only": {
			type: "boolean",
			description: "Output only aggregate transport counts",
			default: false,
		},
		output: {
			type: "string",
			alias: "o",
			description: "Write --json, --markdown, or summary report payload to a file",
		},
	},
	run({ args }) {
		const asJson = Boolean(args.json);
		const asMarkdown = Boolean(args.markdown);
		const summaryOnly = Boolean(
			args["summary-only"] ?? (args as Record<string, unknown>).summaryOnly,
		);
		const outputPath =
			typeof args.output === "string" ? args.output.trim() || undefined : undefined;

		if (asJson && asMarkdown) {
			logger.error("Cannot combine --json and --markdown.");
			process.exit(1);
			return;
		}

		const structuredError = asJson || (!asMarkdown && summaryOnly);
		let sortField: TransportSortField;
		let orderField: TransportOrder | undefined;
		let limitCount: number | undefined;
		let minCount: number | undefined;
		try {
			sortField = parseTransportSort(args.sort as string | undefined);
			orderField = parseCategoryOrder(args.order as string | undefined);
			limitCount = parsePositiveLimit(args.limit as string | undefined);
			minCount = parseMinCount(args["min-count"] as string | undefined);
		} catch (err) {
			const msg = (err as Error).message;
			if (structuredError) {
				console.log(JSON.stringify({ error: msg }, null, 2));
			} else {
				logger.error(msg);
			}
			process.exit(1);
			return;
		}

		const noEnvOnly = isNoEnvFlag(args as Record<string, unknown>);
		let scoped = listAllServers();
		if (args.verified) {
			scoped = scoped.filter((s) => s.verified);
		}
		if (noEnvOnly) {
			scoped = scoped.filter((s) => Object.keys(s.config.env ?? {}).length === 0);
		}

		const transports = filterAndSortTransports(summarizeTransports(scoped), {
			transport: args.transport as string | undefined,
			category: args.category as string | undefined,
			sort: sortField,
			order: orderField,
			limit: limitCount,
			minCount,
			excludeTransport: args.exclude as string | undefined,
			verifiedOnly: Boolean(args.verified),
		});
		const totalEntries = transports.reduce((sum, t) => sum + t.total, 0);
		const totalVerified = transports.reduce((sum, t) => sum + t.verified, 0);
		const totalNoEnv = transports.reduce((sum, t) => sum + t.noEnv, 0);

		if (asMarkdown) {
			const md = formatTransportsMarkdown(transports, { summaryOnly });
			if (outputPath) {
				const written = writeListOutputFile(outputPath, md);
				console.log(
					`\n${pc.green("✓")} Transport Markdown report written to ${pc.cyan(written)}\n`,
				);
			} else {
				process.stdout.write(md);
			}
			return;
		}

		if (asJson || summaryOnly) {
			const payload = summaryOnly
				? {
						totalTransports: transports.length,
						totalEntries,
						totalVerified,
						totalNoEnv,
					}
				: {
						totalTransports: transports.length,
						totalEntries,
						totalVerified,
						totalNoEnv,
						transports,
					};
			const jsonText = JSON.stringify(payload, null, 2);
			if (outputPath) {
				const written = writeListOutputFile(outputPath, jsonText);
				if (!asJson) {
					console.log(
						`\n${pc.green("✓")} Transport summary report written to ${pc.cyan(written)}\n`,
					);
				} else {
					console.log(jsonText);
				}
			} else {
				console.log(jsonText);
			}
			return;
		}

		if (outputPath) {
			const md = formatTransportsMarkdown(transports);
			const written = writeListOutputFile(outputPath, md);
			console.log(`\n${pc.green("✓")} Transport Markdown report written to ${pc.cyan(written)}\n`);
			return;
		}

		console.log(
			`\n${pc.bold("Registry Transports")} (${transports.length} total, ${totalEntries} entries)\n`,
		);
		for (const item of transports) {
			console.log(
				`  ${pc.bold(pc.cyan(item.transport.padEnd(14)))} ${String(item.total).padStart(3)} servers (${item.verified} verified, ${item.noEnv} no-env)`,
			);
		}
		console.log();
	},
});
