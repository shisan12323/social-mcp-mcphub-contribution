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

export type AuthorSortField = "count" | "name" | "verified" | "stars";
export type AuthorOrder = "asc" | "desc";

export interface AuthorSummary {
	author: string;
	total: number;
	verified: number;
	stars: number;
	categories: string[];
	tags: string[];
	servers: string[];
}

export interface AuthorFilterOptions {
	query?: string;
	category?: string;
	sort?: AuthorSortField;
	order?: AuthorOrder;
	limit?: number;
	minCount?: number;
	excludeAuthor?: string;
	verifiedOnly?: boolean;
}

/**
 * Parses `--sort` for `mcphub authors` (`count`, `name`, `verified`, or `stars`).
 */
export function parseAuthorSort(raw: string | undefined): AuthorSortField {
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
 * Aggregates server counts, verification tallies, stars, categories, tags, and server names grouped by author.
 */
export function summarizeAuthors(servers: RegistryServer[]): AuthorSummary[] {
	const groups = new Map<
		string,
		{
			displayName: string;
			total: number;
			verified: number;
			stars: number;
			categories: Set<string>;
			tags: Set<string>;
			servers: Set<string>;
		}
	>();

	for (const server of servers) {
		const rawAuthor = server.author?.trim() || "unknown";
		const key = rawAuthor.toLowerCase();
		const starCount =
			typeof (server as RegistryServer & { stars?: unknown }).stars === "number"
				? ((server as RegistryServer & { stars?: number }).stars ?? 0)
				: 0;

		let entry = groups.get(key);
		if (!entry) {
			entry = {
				displayName: rawAuthor,
				total: 0,
				verified: 0,
				stars: 0,
				categories: new Set<string>(),
				tags: new Set<string>(),
				servers: new Set<string>(),
			};
			groups.set(key, entry);
		}
		entry.total += 1;
		if (server.verified) entry.verified += 1;
		entry.stars += starCount;
		entry.categories.add(server.category || "other");
		for (const tag of server.tags ?? []) {
			const normalizedTag = tag.trim().toLowerCase();
			if (normalizedTag) entry.tags.add(normalizedTag);
		}
		entry.servers.add(server.name);
	}

	return Array.from(groups.values())
		.sort((a, b) => a.displayName.localeCompare(b.displayName))
		.map((info) => ({
			author: info.displayName,
			total: info.total,
			verified: info.verified,
			stars: info.stars,
			categories: Array.from(info.categories).sort((a, b) => a.localeCompare(b)),
			tags: Array.from(info.tags).sort((a, b) => a.localeCompare(b)),
			servers: Array.from(info.servers).sort((a, b) => a.localeCompare(b)),
		}));
}

/**
 * Filters and sorts author summaries by query, category, exclusions, minimum count, verified flag, sort field, and limit.
 */
export function filterAndSortAuthors(
	authors: AuthorSummary[],
	opts: AuthorFilterOptions = {},
): AuthorSummary[] {
	const excluded = new Set(parseCsvFilter(opts.excludeAuthor));
	const categories = new Set(parseCsvFilter(opts.category));
	const query = opts.query?.trim().toLowerCase();

	let items = authors.filter((item) => {
		if (excluded.size > 0 && excluded.has(item.author.toLowerCase())) {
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
		if (
			query &&
			!item.author.toLowerCase().includes(query) &&
			!item.servers.some((srv) => srv.toLowerCase().includes(query)) &&
			!item.tags.some((tag) => tag.toLowerCase().includes(query))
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
			return diff || b.stars - a.stars || a.author.localeCompare(b.author);
		}
		if (sortBy === "verified") {
			const verDiff = asc ? a.verified - b.verified : b.verified - a.verified;
			return verDiff || b.total - a.total || a.author.localeCompare(b.author);
		}
		if (sortBy === "stars") {
			const starDiff = asc ? a.stars - b.stars : b.stars - a.stars;
			return starDiff || b.total - a.total || a.author.localeCompare(b.author);
		}
		return asc ? a.author.localeCompare(b.author) : b.author.localeCompare(a.author);
	});

	if (opts.limit !== undefined) {
		return items.slice(0, opts.limit);
	}
	return items;
}

/**
 * Formats author summaries as a GitHub-Flavored Markdown report.
 */
export function formatAuthorsMarkdown(
	authors: AuthorSummary[],
	options: { summaryOnly?: boolean } = {},
): string {
	const totalEntries = authors.reduce((sum, a) => sum + a.total, 0);
	const totalVerified = authors.reduce((sum, a) => sum + a.verified, 0);
	const totalStars = authors.reduce((sum, a) => sum + a.stars, 0);
	const lines: string[] = [
		"## MCPHub Registry Authors",
		"",
		`- **Authors:** \`${authors.length}\``,
		`- **Total Entries:** \`${totalEntries}\``,
		`- **Verified Entries:** \`${totalVerified}\``,
		`- **Total Stars:** \`${totalStars}\``,
		"",
	];

	if (options.summaryOnly) {
		return `${lines.join("\n")}\n`;
	}

	if (authors.length === 0) {
		lines.push("_No authors matched the specified filters._", "");
		return `${lines.join("\n")}\n`;
	}

	lines.push("| Author | Servers | Verified | Stars | Categories |", "|---|---|---|---|---|");
	for (const item of authors) {
		const cats = item.categories.join(", ");
		lines.push(
			`| \`${escapeListMdCell(item.author)}\` | \`${item.total}\` | \`${item.verified}\` | \`${item.stars}\` | ${escapeListMdCell(cats)} |`,
		);
	}
	lines.push("");
	return `${lines.join("\n")}\n`;
}

export const authorsCommand = defineCommand({
	meta: {
		name: "authors",
		description: "List and summarize MCP registry authors and maintainers with filtering",
	},
	args: {
		search: {
			type: "string",
			alias: "q",
			description: "Filter authors by handle, server name, or tag",
		},
		category: {
			type: "string",
			alias: "c",
			description: "Filter by comma-separated categories",
		},
		verified: {
			type: "boolean",
			description: "Include only authors with verified registry servers",
			default: false,
		},
		"no-env": {
			type: "boolean",
			description: "Count only servers without required environment variables",
			default: false,
		},
		"min-count": {
			type: "string",
			description: "Include only authors with at least N servers",
		},
		exclude: {
			type: "string",
			description: "Comma-separated author names to exclude",
		},
		sort: {
			type: "string",
			description: "Sort authors by: count, name, verified, stars (default: count)",
		},
		order: {
			type: "string",
			description: "Sort direction: asc or desc (default: asc for name, desc for numeric fields)",
		},
		limit: {
			type: "string",
			alias: "n",
			description: "Limit maximum number of authors displayed",
		},
		json: {
			type: "boolean",
			description: "Output results as JSON",
			default: false,
		},
		markdown: {
			type: "boolean",
			description: "Output Markdown authors report",
			default: false,
		},
		"summary-only": {
			type: "boolean",
			description: "Output only aggregate author counts",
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
		let sortField: AuthorSortField;
		let orderField: AuthorOrder | undefined;
		let limitCount: number | undefined;
		let minCount: number | undefined;
		try {
			sortField = parseAuthorSort(args.sort as string | undefined);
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

		const authors = filterAndSortAuthors(summarizeAuthors(scoped), {
			query: (args.search as string | undefined) || undefined,
			category: args.category as string | undefined,
			sort: sortField,
			order: orderField,
			limit: limitCount,
			minCount,
			excludeAuthor: args.exclude as string | undefined,
			verifiedOnly: Boolean(args.verified),
		});
		const totalEntries = authors.reduce((sum, a) => sum + a.total, 0);
		const totalVerified = authors.reduce((sum, a) => sum + a.verified, 0);
		const totalStars = authors.reduce((sum, a) => sum + a.stars, 0);

		if (asMarkdown) {
			const md = formatAuthorsMarkdown(authors, { summaryOnly });
			if (outputPath) {
				const written = writeListOutputFile(outputPath, md);
				console.log(`\n${pc.green("✓")} Author Markdown report written to ${pc.cyan(written)}\n`);
			} else {
				process.stdout.write(md);
			}
			return;
		}

		if (asJson || summaryOnly) {
			const payload = summaryOnly
				? {
						totalAuthors: authors.length,
						totalEntries,
						totalVerified,
						totalStars,
					}
				: {
						totalAuthors: authors.length,
						totalEntries,
						totalVerified,
						totalStars,
						authors,
					};
			const jsonText = JSON.stringify(payload, null, 2);
			if (outputPath) {
				const written = writeListOutputFile(outputPath, jsonText);
				if (!asJson) {
					console.log(`\n${pc.green("✓")} Author summary report written to ${pc.cyan(written)}\n`);
				} else {
					console.log(jsonText);
				}
			} else {
				console.log(jsonText);
			}
			return;
		}

		if (outputPath) {
			const md = formatAuthorsMarkdown(authors);
			const written = writeListOutputFile(outputPath, md);
			console.log(`\n${pc.green("✓")} Author Markdown report written to ${pc.cyan(written)}\n`);
			return;
		}

		console.log(
			`\n${pc.bold("Registry Authors")} (${authors.length} total, ${totalEntries} entries)\n`,
		);
		for (const item of authors) {
			console.log(
				`  ${pc.bold(pc.cyan(item.author.padEnd(24)))} ${String(item.total).padStart(3)} servers (${item.verified} verified, ${item.stars} stars)`,
			);
		}
		console.log();
	},
});
