import { defineCommand } from "citty";
import pc from "picocolors";
import type { RegistryServer } from "../clients/types.js";
import { listAllServers } from "../core/registry-loader.js";
import { logger } from "../utils/logger.js";
import { type CategoryOrder, parseCategoryOrder } from "./categories-command.js";
import {
	escapeListMdCell,
	isNoEnvFlag,
	parseCsvFilter,
	parsePositiveLimit,
	writeListOutputFile,
} from "./list-command.js";

export type CoverageSortField = "total" | "verified" | "rate" | "category";

export interface CategoryCoverageRow {
	category: string;
	total: number;
	verified: number;
	noEnv: number;
	withDocs: number;
	verifiedRatePct: number;
	sources: Record<string, number>;
}

export interface CoverageAudit {
	totalServers: number;
	totalCategories: number;
	verifiedServers: number;
	noEnvServers: number;
	withDocsServers: number;
	overallVerifiedRatePct: number;
	sourceTotals: Record<string, number>;
}

export interface CoverageReport {
	audit: CoverageAudit;
	categories: CategoryCoverageRow[];
}

export interface CoverageFilterOptions {
	source?: string;
	category?: string;
	exclude?: string;
	verifiedOnly?: boolean;
	noEnvOnly?: boolean;
	sort?: CoverageSortField;
	order?: CategoryOrder;
	top?: number;
}

/**
 * Parses `--sort` for `mcphub coverage` (`total`, `verified`, `rate`, or `category`).
 */
export function parseCoverageSort(raw: string | undefined): CoverageSortField {
	if (raw === undefined || raw.trim() === "") return "total";
	const normalized = raw.trim().toLowerCase();
	if (
		normalized === "total" ||
		normalized === "verified" ||
		normalized === "rate" ||
		normalized === "category"
	) {
		return normalized;
	}
	throw new Error(`Invalid --sort value: ${raw}. Expected total, verified, rate, or category.`);
}

/**
 * Builds a category x source & readiness coverage matrix across curated registry cards.
 */
export function buildCoverageReport(
	servers: RegistryServer[],
	opts: CoverageFilterOptions = {},
): CoverageReport {
	const sources = new Set(parseCsvFilter(opts.source));
	const categories = new Set(parseCsvFilter(opts.category));
	const excludes = new Set(parseCsvFilter(opts.exclude));
	const sortField = opts.sort ?? "total";
	const order: CategoryOrder = opts.order ?? (sortField === "category" ? "asc" : "desc");

	const filtered = servers.filter((server) => {
		if (sources.size > 0 && !sources.has(server.source.trim().toLowerCase())) {
			return false;
		}
		if (categories.size > 0 && !categories.has(server.category.trim().toLowerCase())) {
			return false;
		}
		if (excludes.has(server.name.trim().toLowerCase())) {
			return false;
		}
		if (opts.verifiedOnly && !server.verified) {
			return false;
		}
		if (opts.noEnvOnly && Object.keys(server.config.env ?? {}).length > 0) {
			return false;
		}
		return true;
	});

	const sourceTotals: Record<string, number> = {};
	const map = new Map<
		string,
		{
			category: string;
			total: number;
			verified: number;
			noEnv: number;
			withDocs: number;
			sources: Record<string, number>;
		}
	>();

	for (const server of filtered) {
		const cat = server.category.trim() || "other";
		const src = server.source.trim().toLowerCase() || "unknown";
		sourceTotals[src] = (sourceTotals[src] ?? 0) + 1;

		let entry = map.get(cat);
		if (!entry) {
			entry = {
				category: cat,
				total: 0,
				verified: 0,
				noEnv: 0,
				withDocs: 0,
				sources: {},
			};
			map.set(cat, entry);
		}
		entry.total += 1;
		if (server.verified) entry.verified += 1;
		if (Object.keys(server.config.env ?? {}).length === 0) entry.noEnv += 1;
		if (server.links?.docs?.trim().startsWith("https://")) entry.withDocs += 1;
		entry.sources[src] = (entry.sources[src] ?? 0) + 1;
	}

	let rows: CategoryCoverageRow[] = Array.from(map.values()).map((entry) => ({
		...entry,
		verifiedRatePct: entry.total > 0 ? Math.round((entry.verified / entry.total) * 1000) / 10 : 0,
	}));

	const dir = order === "asc" ? 1 : -1;
	rows.sort((a, b) => {
		let cmp = 0;
		if (sortField === "verified") {
			cmp = a.verified - b.verified || a.total - b.total;
		} else if (sortField === "rate") {
			cmp = a.verifiedRatePct - b.verifiedRatePct || a.total - b.total;
		} else if (sortField === "category") {
			cmp = a.category.localeCompare(b.category);
		} else {
			cmp = a.total - b.total || a.verified - b.verified;
		}
		if (cmp !== 0) return cmp * dir;
		return a.category.localeCompare(b.category);
	});

	if (opts.top !== undefined) {
		rows = rows.slice(0, opts.top);
	}

	const totalServers = filtered.length;
	const verifiedServers = filtered.filter((s) => s.verified).length;
	const noEnvServers = filtered.filter((s) => Object.keys(s.config.env ?? {}).length === 0).length;
	const withDocsServers = filtered.filter((s) =>
		s.links?.docs?.trim().startsWith("https://"),
	).length;

	return {
		audit: {
			totalServers,
			totalCategories: rows.length,
			verifiedServers,
			noEnvServers,
			withDocsServers,
			overallVerifiedRatePct:
				totalServers > 0 ? Math.round((verifiedServers / totalServers) * 1000) / 10 : 0,
			sourceTotals,
		},
		categories: rows,
	};
}

/**
 * Formats category x source coverage table for terminal output.
 */
export function formatCoverageTable(report: CoverageReport): string {
	const { audit } = report;
	const lines: string[] = [
		`Registry Coverage (${audit.totalServers} servers across ${audit.totalCategories} categories | verified=${audit.verifiedServers} (${audit.overallVerifiedRatePct}%), no-env=${audit.noEnvServers})`,
		"",
	];

	if (report.categories.length === 0) {
		lines.push("No categories matched your filters.");
		return lines.join("\n");
	}

	const catW = Math.max(10, ...report.categories.map((c) => c.category.length));
	lines.push(`${"Category".padEnd(catW)}  Total  Verified  Rate%  NoEnv  Docs  Sources`);
	lines.push(`${"-".repeat(catW)}  -----  --------  -----  -----  ----  -------`);

	for (const row of report.categories) {
		const srcSummary = Object.entries(row.sources)
			.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
			.map(([k, v]) => `${k}=${v}`)
			.join(", ");
		lines.push(
			`${row.category.padEnd(catW)}  ${String(row.total).padStart(5)}  ${String(row.verified).padStart(8)}  ${String(row.verifiedRatePct).padStart(5)}  ${String(row.noEnv).padStart(5)}  ${String(row.withDocs).padStart(4)}  ${srcSummary}`,
		);
	}

	return lines.join("\n");
}

/**
 * Formats category coverage matrix as GitHub-flavored Markdown.
 */
export function formatCoverageMarkdown(
	report: CoverageReport,
	options: { summaryOnly?: boolean } = {},
): string {
	const { audit } = report;
	const sourceLine = Object.entries(audit.sourceTotals)
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.map(([k, v]) => `${k}=${v}`)
		.join(", ");

	const lines: string[] = [
		"## MCPHub Registry Coverage",
		"",
		`- **Servers:** \`${audit.totalServers}\` | **Categories:** \`${audit.totalCategories}\` | **Verified:** \`${audit.verifiedServers}\` (\`${audit.overallVerifiedRatePct}%\`)`,
		`- **No-Env:** \`${audit.noEnvServers}\` | **With Docs:** \`${audit.withDocsServers}\` | **Sources:** \`${sourceLine || "none"}\``,
	];

	if (!options.summaryOnly && report.categories.length > 0) {
		lines.push("");
		lines.push("| Category | Total | Verified | Rate% | No-Env | Docs | Sources |");
		lines.push("| --- | --- | --- | --- | --- | --- | --- |");
		for (const row of report.categories) {
			const srcText = Object.entries(row.sources)
				.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
				.map(([k, v]) => `${k}=${v}`)
				.join(", ");
			lines.push(
				`| \`${escapeListMdCell(row.category)}\` | \`${row.total}\` | \`${row.verified}\` | \`${row.verifiedRatePct}%\` | \`${row.noEnv}\` | \`${row.withDocs}\` | ${escapeListMdCell(srcText)} |`,
			);
		}
	}

	return lines.join("\n");
}

export const coverageCommand = defineCommand({
	meta: {
		name: "coverage",
		description:
			"Summarize category x source coverage, verified ratio, no-env readiness, and docs coverage",
	},
	args: {
		source: {
			type: "string",
			alias: "s",
			description: "Filter by comma-separated source",
		},
		category: {
			type: "string",
			alias: "c",
			description: "Filter by comma-separated category",
		},
		exclude: {
			type: "string",
			description: "Exclude comma-separated server names",
		},
		verified: {
			type: "boolean",
			description: "Only include verified servers",
		},
		"no-env": {
			type: "boolean",
			description: "Only include servers requiring no environment variables",
		},
		sort: {
			type: "string",
			description: "Sort categories by total, verified, rate, or category",
		},
		order: {
			type: "string",
			description: "Sort order: asc or desc",
		},
		top: {
			type: "string",
			description: "Maximum categories to display",
		},
		limit: {
			type: "string",
			description: "Alias for --top",
		},
		"summary-only": {
			type: "boolean",
			description: "Emit only aggregate totals",
		},
		format: {
			type: "string",
			description: "Output format: table, json, or markdown",
		},
		json: {
			type: "boolean",
			description: "Output coverage matrix as JSON",
		},
		markdown: {
			type: "boolean",
			description: "Output coverage matrix as Markdown",
		},
		output: {
			type: "string",
			alias: "o",
			description: "Write report to a file path",
		},
	},
	run({ args }) {
		if (args.json && args.markdown) {
			logger.error("Cannot combine --json and --markdown. Choose one output format.");
			process.exit(1);
		}
		const formatRaw = args.format ? args.format.trim().toLowerCase() : "";
		if (formatRaw && formatRaw !== "table" && formatRaw !== "json" && formatRaw !== "markdown") {
			logger.error(`Invalid --format value: ${args.format}. Expected table, json, or markdown.`);
			process.exit(1);
		}
		if (args.json && formatRaw && formatRaw !== "json") {
			logger.error(`Cannot combine --json with --format ${args.format}.`);
			process.exit(1);
		}
		if (args.markdown && formatRaw && formatRaw !== "markdown") {
			logger.error(`Cannot combine --markdown with --format ${args.format}.`);
			process.exit(1);
		}

		let sortField: CoverageSortField;
		let order: CategoryOrder | undefined;
		let top: number | undefined;
		try {
			sortField = parseCoverageSort(args.sort);
			order = args.order ? parseCategoryOrder(args.order) : undefined;
			top = parsePositiveLimit(args.top ?? args.limit);
		} catch (err) {
			logger.error(err instanceof Error ? err.message : String(err));
			process.exit(1);
		}

		const report = buildCoverageReport(listAllServers(), {
			source: args.source,
			category: args.category,
			exclude: args.exclude,
			verifiedOnly: Boolean(args.verified),
			noEnvOnly: isNoEnvFlag(args),
			sort: sortField,
			order,
			top,
		});

		const outputMode = args.json ? "json" : args.markdown ? "markdown" : formatRaw || "table";

		if (outputMode === "markdown") {
			const md = formatCoverageMarkdown(report, {
				summaryOnly: Boolean(args["summary-only"]),
			});
			if (args.output) {
				const written = writeListOutputFile(args.output, `${md}\n`);
				logger.success(`Wrote coverage report to ${written}`);
			} else {
				console.log(md);
			}
			return;
		}

		if (outputMode === "json") {
			const payload: Record<string, unknown> = {
				audit: report.audit,
			};
			if (!args["summary-only"]) {
				payload.categories = report.categories;
			}
			const serialized = JSON.stringify(payload, null, 2);
			if (args.output) {
				const written = writeListOutputFile(args.output, `${serialized}\n`);
				logger.success(`Wrote coverage report to ${written}`);
			} else {
				console.log(serialized);
			}
			return;
		}

		if (args["summary-only"]) {
			logger.bold(
				`Registry Coverage (${report.audit.totalServers} servers across ${report.audit.totalCategories} categories)`,
			);
			console.log(
				`Verified: ${report.audit.verifiedServers} (${report.audit.overallVerifiedRatePct}%) | No-Env: ${report.audit.noEnvServers} | Docs: ${report.audit.withDocsServers}`,
			);
			return;
		}

		if (report.categories.length === 0) {
			logger.info("No categories matched your filters.");
			return;
		}

		const table = formatCoverageTable(report);
		if (args.output) {
			const written = writeListOutputFile(args.output, `${table}\n`);
			logger.success(`Wrote coverage report to ${written}`);
		} else {
			const [header, ...rest] = table.split("\n");
			console.log(pc.bold(header));
			for (const line of rest) {
				console.log(line);
			}
		}
	},
});
