import { defineCommand } from "citty";
import pc from "picocolors";
import type { RegistryServer } from "../clients/types.js";
import { listAllServers } from "../core/registry-loader.js";
import { logger } from "../utils/logger.js";
import { parseCategoryOrder, parseMinCount } from "./categories-command.js";
import {
	escapeListMdCell,
	parseCsvFilter,
	parsePositiveLimit,
	writeListOutputFile,
} from "./list-command.js";

export type EnvVarSortField = "count" | "name" | "verified" | "required";
export type EnvVarOrder = "asc" | "desc";

export interface EnvVarSummary {
	envVar: string;
	total: number;
	verified: number;
	required: number;
	hasDefault: number;
	categories: string[];
	tags: string[];
	servers: string[];
}

export interface EnvVarFilterOptions {
	envVar?: string;
	category?: string;
	sort?: EnvVarSortField;
	order?: EnvVarOrder;
	limit?: number;
	minCount?: number;
	excludeEnvVar?: string;
	verifiedOnly?: boolean;
	requiredOnly?: boolean;
}

/**
 * Parses `--sort` for `mcphub env-vars` (`count`, `name`, `verified`, or `required`).
 */
export function parseEnvVarSort(raw: string | undefined): EnvVarSortField {
	if (raw === undefined || raw.trim() === "") return "count";
	const normalized = raw.trim().toLowerCase();
	if (
		normalized === "count" ||
		normalized === "name" ||
		normalized === "verified" ||
		normalized === "required"
	) {
		return normalized;
	}
	throw new Error(`Invalid --sort value: ${raw}. Expected count, name, verified, or required.`);
}

/**
 * Aggregates server counts, verification tallies, required vs default values, categories, and tags grouped by environment variable key.
 */
export function summarizeEnvVars(servers: RegistryServer[]): EnvVarSummary[] {
	const groups = new Map<
		string,
		{
			total: number;
			verified: number;
			required: number;
			hasDefault: number;
			categories: Set<string>;
			tags: Set<string>;
			servers: Set<string>;
		}
	>();

	for (const server of servers) {
		for (const [rawKey, rawVal] of Object.entries(server.config.env ?? {})) {
			const envVar = rawKey.trim();
			if (!envVar) continue;
			let entry = groups.get(envVar);
			if (!entry) {
				entry = {
					total: 0,
					verified: 0,
					required: 0,
					hasDefault: 0,
					categories: new Set<string>(),
					tags: new Set<string>(),
					servers: new Set<string>(),
				};
				groups.set(envVar, entry);
			}
			entry.total += 1;
			if (server.verified) entry.verified += 1;
			const val = typeof rawVal === "string" ? rawVal.trim() : "";
			if (val.length > 0) {
				entry.hasDefault += 1;
			} else {
				entry.required += 1;
			}
			entry.categories.add(server.category || "other");
			for (const tag of server.tags ?? []) {
				const normalizedTag = tag.trim().toLowerCase();
				if (normalizedTag) entry.tags.add(normalizedTag);
			}
			entry.servers.add(server.name);
		}
	}

	return Array.from(groups.entries())
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([envVar, info]) => ({
			envVar,
			total: info.total,
			verified: info.verified,
			required: info.required,
			hasDefault: info.hasDefault,
			categories: Array.from(info.categories).sort((a, b) => a.localeCompare(b)),
			tags: Array.from(info.tags).sort((a, b) => a.localeCompare(b)),
			servers: Array.from(info.servers).sort((a, b) => a.localeCompare(b)),
		}));
}

/**
 * Filters and sorts environment variable summaries by variable name, category, exclusions, minimum count, verified/required flags, sort field, and limit.
 */
export function filterAndSortEnvVars(
	envVars: EnvVarSummary[],
	opts: EnvVarFilterOptions = {},
): EnvVarSummary[] {
	const excluded = new Set(parseCsvFilter(opts.excludeEnvVar));
	const categories = new Set(parseCsvFilter(opts.category));
	const wanted = new Set(parseCsvFilter(opts.envVar));

	let items = envVars.filter((item) => {
		if (excluded.size > 0 && excluded.has(item.envVar.toLowerCase())) {
			return false;
		}
		if (wanted.size > 0 && !wanted.has(item.envVar.toLowerCase())) {
			return false;
		}
		if (opts.verifiedOnly && item.verified === 0) {
			return false;
		}
		if (opts.requiredOnly && item.required === 0) {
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
			return diff || b.verified - a.verified || a.envVar.localeCompare(b.envVar);
		}
		if (sortBy === "verified") {
			const verDiff = asc ? a.verified - b.verified : b.verified - a.verified;
			return verDiff || b.total - a.total || a.envVar.localeCompare(b.envVar);
		}
		if (sortBy === "required") {
			const reqDiff = asc ? a.required - b.required : b.required - a.required;
			return reqDiff || b.total - a.total || a.envVar.localeCompare(b.envVar);
		}
		return asc ? a.envVar.localeCompare(b.envVar) : b.envVar.localeCompare(a.envVar);
	});

	if (opts.limit !== undefined) {
		return items.slice(0, opts.limit);
	}
	return items;
}

/**
 * Formats environment variable summaries as a GitHub-Flavored Markdown report.
 */
export function formatEnvVarsMarkdown(
	envVars: EnvVarSummary[],
	options: { summaryOnly?: boolean } = {},
): string {
	const totalReferences = envVars.reduce((sum, item) => sum + item.total, 0);
	const totalRequired = envVars.reduce((sum, item) => sum + item.required, 0);
	const totalWithDefault = envVars.reduce((sum, item) => sum + item.hasDefault, 0);
	const lines: string[] = [
		"## MCPHub Registry Environment Variables",
		"",
		`- **Environment Variables:** \`${envVars.length}\``,
		`- **Total References:** \`${totalReferences}\``,
		`- **Required Placeholders:** \`${totalRequired}\``,
		`- **With Default Value:** \`${totalWithDefault}\``,
		"",
	];

	if (options.summaryOnly) {
		return `${lines.join("\n")}\n`;
	}

	if (envVars.length === 0) {
		lines.push("_No environment variables matched the specified filters._", "");
		return `${lines.join("\n")}\n`;
	}

	lines.push(
		"| Env Variable | Servers | Verified | Required | With Default | Categories |",
		"|---|---|---|---|---|---|",
	);
	for (const item of envVars) {
		const cats = item.categories.join(", ");
		lines.push(
			`| \`${escapeListMdCell(item.envVar)}\` | \`${item.total}\` | \`${item.verified}\` | \`${item.required}\` | \`${item.hasDefault}\` | ${escapeListMdCell(cats)} |`,
		);
	}
	lines.push("");
	return `${lines.join("\n")}\n`;
}

export const envVarsCommand = defineCommand({
	meta: {
		name: "env-vars",
		description: "Audit and filter environment variable requirements across the MCP registry",
	},
	args: {
		env: {
			type: "string",
			alias: "e",
			description: "Filter by comma-separated env var names (e.g. GITHUB_TOKEN,BRAVE_API_KEY)",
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
		"required-only": {
			type: "boolean",
			description: "Include only environment variables with empty placeholder values",
			default: false,
		},
		"min-count": {
			type: "string",
			description: "Include only env vars referenced by at least N servers",
		},
		exclude: {
			type: "string",
			description: "Comma-separated env var names to exclude",
		},
		sort: {
			type: "string",
			description: "Sort env vars by: count, name, verified, required (default: count)",
		},
		order: {
			type: "string",
			description: "Sort direction: asc or desc (default: asc for name, desc for numeric fields)",
		},
		limit: {
			type: "string",
			alias: "n",
			description: "Limit maximum number of env vars displayed",
		},
		json: {
			type: "boolean",
			description: "Output results as JSON",
			default: false,
		},
		markdown: {
			type: "boolean",
			description: "Output Markdown env vars report",
			default: false,
		},
		"summary-only": {
			type: "boolean",
			description: "Output only aggregate env var counts",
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
		const requiredOnly = Boolean(
			args["required-only"] ?? (args as Record<string, unknown>).requiredOnly,
		);
		const outputPath =
			typeof args.output === "string" ? args.output.trim() || undefined : undefined;

		if (asJson && asMarkdown) {
			logger.error("Cannot combine --json and --markdown.");
			process.exit(1);
			return;
		}

		const structuredError = asJson || (!asMarkdown && summaryOnly);
		let sortField: EnvVarSortField;
		let orderField: EnvVarOrder | undefined;
		let limitCount: number | undefined;
		let minCount: number | undefined;
		try {
			sortField = parseEnvVarSort(args.sort as string | undefined);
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

		let scoped = listAllServers();
		if (args.verified) {
			scoped = scoped.filter((s) => s.verified);
		}

		const envVars = filterAndSortEnvVars(summarizeEnvVars(scoped), {
			envVar: args.env as string | undefined,
			category: args.category as string | undefined,
			sort: sortField,
			order: orderField,
			limit: limitCount,
			minCount,
			excludeEnvVar: args.exclude as string | undefined,
			verifiedOnly: Boolean(args.verified),
			requiredOnly,
		});
		const totalReferences = envVars.reduce((sum, item) => sum + item.total, 0);
		const totalRequired = envVars.reduce((sum, item) => sum + item.required, 0);
		const totalWithDefault = envVars.reduce((sum, item) => sum + item.hasDefault, 0);

		if (asMarkdown) {
			const md = formatEnvVarsMarkdown(envVars, { summaryOnly });
			if (outputPath) {
				const written = writeListOutputFile(outputPath, md);
				console.log(
					`\n${pc.green("✓")} Environment variables Markdown report written to ${pc.cyan(written)}\n`,
				);
			} else {
				process.stdout.write(md);
			}
			return;
		}

		if (asJson || summaryOnly) {
			const payload = summaryOnly
				? {
						totalEnvVars: envVars.length,
						totalReferences,
						totalRequired,
						totalWithDefault,
					}
				: {
						totalEnvVars: envVars.length,
						totalReferences,
						totalRequired,
						totalWithDefault,
						envVars,
					};
			const jsonText = JSON.stringify(payload, null, 2);
			if (outputPath) {
				const written = writeListOutputFile(outputPath, jsonText);
				if (!asJson) {
					console.log(
						`\n${pc.green("✓")} Environment variables summary report written to ${pc.cyan(written)}\n`,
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
			const md = formatEnvVarsMarkdown(envVars);
			const written = writeListOutputFile(outputPath, md);
			console.log(
				`\n${pc.green("✓")} Environment variables Markdown report written to ${pc.cyan(written)}\n`,
			);
			return;
		}

		console.log(
			`\n${pc.bold("Registry Environment Variables")} (${envVars.length} unique, ${totalReferences} references)\n`,
		);
		for (const item of envVars) {
			console.log(
				`  ${pc.bold(pc.cyan(item.envVar.padEnd(32)))} ${String(item.total).padStart(3)} servers (${item.required} required, ${item.hasDefault} default)`,
			);
		}
		console.log();
	},
});
