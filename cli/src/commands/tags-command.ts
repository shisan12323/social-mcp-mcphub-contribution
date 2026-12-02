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

export type TagSortField = "count" | "name" | "verified" | "stars";
export type TagOrder = "asc" | "desc";

export interface TagSummary {
	tag: string;
	total: number;
	verified: number;
	stars: number;
	categories: string[];
	servers: string[];
}

export interface TagFilterOptions {
	query?: string;
	category?: string;
	sort?: TagSortField;
	order?: TagOrder;
	limit?: number;
	minCount?: number;
	excludeTag?: string;
}

/**
 * Parses `--sort` for `mcphub tags` (`count`, `name`, `verified`, or `stars`).
 */
export function parseTagSort(raw: string | undefined): TagSortField {
	if (raw === undefined || raw.trim() === "") return "count";
	const normalized = raw.trim().toLowerCase();
	if (
		normalized === "count" ||
		normalized === "name" ||
		normalized === "verified" ||
		normalized === "stars"
	) {
		return normalized;
	}
	throw new Error(`Invalid --sort value: ${raw}. Expected count, name, verified, or stars.`);
}

/**
 * Aggregates server counts, verification tallies, categories, and star sums grouped by tag.
 */
export function summarizeTags(servers: RegistryServer[]): TagSummary[] {
	const groups = new Map<
		string,
		{
			total: number;
			verified: number;
			stars: number;
			categories: Set<string>;
			servers: Set<string>;
		}
	>();

	for (const server of servers) {
		const tags = server.tags ?? [];
		const starCount =
			typeof (server as RegistryServer & { stars?: unknown }).stars === "number"
				? ((server as RegistryServer & { stars?: number }).stars ?? 0)
				: 0;
		const seenForServer = new Set<string>();
		for (const rawTag of tags) {
			const tag = rawTag.trim().toLowerCase();
			if (!tag || seenForServer.has(tag)) continue;
			seenForServer.add(tag);

			let entry = groups.get(tag);
			if (!entry) {
				entry = {
					total: 0,
					verified: 0,
					stars: 0,
					categories: new Set<string>(),
					servers: new Set<string>(),
				};
				groups.set(tag, entry);
			}
			entry.total += 1;
			if (server.verified) entry.verified += 1;
			entry.stars += starCount;
			entry.categories.add(server.category || "other");
			entry.servers.add(server.name);
		}
	}

	return Array.from(groups.entries())
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([tag, info]) => ({
			tag,
			total: info.total,
			verified: info.verified,
			stars: info.stars,
			categories: Array.from(info.categories).sort((a, b) => a.localeCompare(b)),
			servers: Array.from(info.servers).sort((a, b) => a.localeCompare(b)),
		}));
}

/**
 * Filters and sorts tag summaries by query, category, exclusions, minimum count, sort field, and limit.
 */
export function filterAndSortTags(tags: TagSummary[], opts: TagFilterOptions = {}): TagSummary[] {
	const excluded = new Set(parseCsvFilter(opts.excludeTag));
	const categories = new Set(parseCsvFilter(opts.category));
	const query = opts.query?.trim().toLowerCase();

	let items = tags.filter((item) => {
		if (excluded.size > 0 && excluded.has(item.tag.toLowerCase())) {
			return false;
		}
		if (opts.minCount !== undefined && item.total < opts.minCount) {
			return false;
		}
		if (categories.size > 0 && !item.categories.some((cat) => categories.has(cat.toLowerCase()))) {
			return false;
		}
		if (
			query &&
			!item.tag.toLowerCase().includes(query) &&
			!item.servers.some((srv) => srv.toLowerCase().includes(query))
		) {
			return false;
		}
		return true;
	});

	const sortBy = opts.sort ?? "count";
	const asc = opts.order ? opts.order === "asc" : sortBy === "name";
	items = [...items].sort((a, b) => {
		if (sortBy === "count") {
			const diff = asc ? a.total - b.total : b.total - a.total;
			return diff || a.tag.localeCompare(b.tag);
		}
		if (sortBy === "verified") {
			const verDiff = asc ? a.verified - b.verified : b.verified - a.verified;
			const totalDiff = asc ? a.total - b.total : b.total - a.total;
			return verDiff || totalDiff || a.tag.localeCompare(b.tag);
		}
		if (sortBy === "stars") {
			const starDiff = asc ? a.stars - b.stars : b.stars - a.stars;
			const totalDiff = asc ? a.total - b.total : b.total - a.total;
			return starDiff || totalDiff || a.tag.localeCompare(b.tag);
		}
		return asc ? a.tag.localeCompare(b.tag) : b.tag.localeCompare(a.tag);
	});

	if (opts.limit !== undefined) {
		return items.slice(0, opts.limit);
	}
	return items;
}

/**
 * Formats tag summaries as a GitHub-Flavored Markdown report.
 */
export function formatTagsMarkdown(
	tags: TagSummary[],
	options: { summaryOnly?: boolean } = {},
): string {
	const totalOccurrences = tags.reduce((sum, item) => sum + item.total, 0);
	const uniqueServers = new Set(tags.flatMap((item) => item.servers)).size;
	const lines: string[] = [
		"## MCPHub Registry Tags",
		"",
		`- **Tags:** \`${tags.length}\``,
		`- **Tagged Servers:** \`${uniqueServers}\``,
		`- **Tag Assignments:** \`${totalOccurrences}\``,
		"",
	];

	if (options.summaryOnly) {
		return `${lines.join("\n")}\n`;
	}

	if (tags.length === 0) {
		lines.push("_No tags matched the specified filters._", "");
		return `${lines.join("\n")}\n`;
	}

	lines.push("| Tag | Servers | Verified | Categories | Sample Servers |", "|---|---|---|---|---|");
	for (const item of tags) {
		const catsRaw =
			item.categories.slice(0, 3).join(", ") + (item.categories.length > 3 ? ", …" : "");
		const sampleRaw = item.servers.slice(0, 5).join(", ") + (item.servers.length > 5 ? ", …" : "");
		lines.push(
			`| \`${escapeListMdCell(item.tag)}\` | \`${item.total}\` | \`${item.verified}\` | ${catsRaw ? escapeListMdCell(catsRaw) : "—"} | ${sampleRaw ? escapeListMdCell(sampleRaw) : "—"} |`,
		);
	}
	lines.push("");
	return `${lines.join("\n")}\n`;
}

export const tagsCommand = defineCommand({
	meta: {
		name: "tags",
		description: "Summarize and filter registry tags across curated MCP servers",
	},
	args: {
		search: {
			type: "string",
			alias: "q",
			description: "Filter tags by tag or server name substring",
		},
		category: {
			type: "string",
			alias: "c",
			description:
				"Filter servers by category (supports comma-separated values) before summarizing tags",
		},
		verified: {
			type: "boolean",
			description: "Count only verified servers",
			default: false,
		},
		"no-env": {
			type: "boolean",
			description: "Count only servers with no required environment variables",
			default: false,
		},
		"min-count": {
			type: "string",
			description: "Include only tags present on at least N servers",
		},
		exclude: {
			type: "string",
			description: "Comma-separated tag names to exclude",
		},
		sort: {
			type: "string",
			description: "Sort tags by: count, name, verified, stars (default: count)",
		},
		order: {
			type: "string",
			description:
				"Sort direction: asc or desc (default: asc for name, desc for count/verified/stars)",
		},
		limit: {
			type: "string",
			alias: "n",
			description: "Limit maximum number of tags displayed",
		},
		json: {
			type: "boolean",
			description: "Output results as JSON",
			default: false,
		},
		markdown: {
			type: "boolean",
			description: "Output Markdown tag report",
			default: false,
		},
		"summary-only": {
			type: "boolean",
			description: "Output only aggregate tag and server counts",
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
		let sortField: TagSortField;
		let orderField: TagOrder | undefined;
		let limitCount: number | undefined;
		let minCount: number | undefined;
		try {
			sortField = parseTagSort(args.sort as string | undefined);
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
		const categorySet = new Set(parseCsvFilter(args.category as string | undefined));
		let scoped = listAllServers();
		if (categorySet.size > 0) {
			scoped = scoped.filter((s) => categorySet.has(s.category.toLowerCase()));
		}
		if (args.verified) {
			scoped = scoped.filter((s) => s.verified);
		}
		if (noEnvOnly) {
			scoped = scoped.filter((s) => Object.keys(s.config.env ?? {}).length === 0);
		}

		const tags = filterAndSortTags(summarizeTags(scoped), {
			query: (args.search as string | undefined) || undefined,
			sort: sortField,
			order: orderField,
			limit: limitCount,
			minCount,
			excludeTag: args.exclude as string | undefined,
		});
		const taggedServers = new Set(tags.flatMap((item) => item.servers)).size;
		const totalAssignments = tags.reduce((sum, item) => sum + item.total, 0);

		if (asMarkdown) {
			const md = formatTagsMarkdown(tags, { summaryOnly });
			if (outputPath) {
				const written = writeListOutputFile(outputPath, md);
				console.log(`\n${pc.green("✓")} Tag Markdown report written to ${pc.cyan(written)}\n`);
			} else {
				process.stdout.write(md);
			}
			return;
		}

		if (asJson || summaryOnly) {
			const payload = summaryOnly
				? {
						totalTags: tags.length,
						taggedServers,
						totalAssignments,
					}
				: {
						totalTags: tags.length,
						taggedServers,
						totalAssignments,
						tags,
					};
			const jsonText = JSON.stringify(payload, null, 2);
			if (outputPath) {
				const written = writeListOutputFile(outputPath, jsonText);
				if (!asJson) {
					console.log(`\n${pc.green("✓")} Tag summary report written to ${pc.cyan(written)}\n`);
				} else {
					console.log(jsonText);
				}
			} else {
				console.log(jsonText);
			}
			return;
		}

		if (outputPath) {
			const md = formatTagsMarkdown(tags);
			const written = writeListOutputFile(outputPath, md);
			console.log(`\n${pc.green("✓")} Tag Markdown report written to ${pc.cyan(written)}\n`);
			return;
		}

		console.log(
			`\n${pc.bold("Registry Tags")} (${tags.length} tags across ${taggedServers} servers)\n`,
		);
		for (const item of tags) {
			const verBadge = pc.green(`${item.verified} verified`);
			console.log(
				`  ${pc.bold(pc.cyan(item.tag.padEnd(20)))} ${String(item.total).padStart(2)} servers (${verBadge})  ${pc.dim(item.servers.slice(0, 5).join(", ") + (item.servers.length > 5 ? ", …" : ""))}`,
			);
		}
		console.log();
	},
});
