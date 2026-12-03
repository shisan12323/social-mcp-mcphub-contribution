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

export type HealthStatusFilter = "all" | "ready" | "fair" | "needs-work";
export type HealthTier = "ready" | "fair" | "needs-work";
export type HealthSortField = "score" | "name" | "category" | "issues";

export interface ServerHealthCheck {
	name: string;
	category: string;
	source: string;
	verified: boolean;
	score: number;
	tier: HealthTier;
	hasRepo: boolean;
	hasDocs: boolean;
	hasHomepage: boolean;
	issues: string[];
}

export interface HealthAuditSummary {
	totalServers: number;
	averageScore: number;
	readyCount: number;
	fairCount: number;
	needsWorkCount: number;
	verifiedCount: number;
	missingDocsCount: number;
	missingHomepageCount: number;
}

export interface HealthReport {
	audit: HealthAuditSummary;
	servers: ServerHealthCheck[];
}

export interface HealthFilterOptions {
	source?: string;
	category?: string;
	exclude?: string;
	verifiedOnly?: boolean;
	noEnvOnly?: boolean;
	status?: HealthStatusFilter;
	minScore?: number;
	maxScore?: number;
	sort?: HealthSortField;
	order?: CategoryOrder;
	top?: number;
}

function isHttpsUrl(value: string | undefined): boolean {
	if (!value) return false;
	const trimmed = value.trim();
	if (!trimmed) return false;
	try {
		const parsed = new URL(trimmed);
		return parsed.protocol === "https:";
	} catch {
		return false;
	}
}

/**
 * Parses `--status` filter (`all`, `ready`, `fair`, or `needs-work`).
 */
export function parseHealthStatus(raw: string | undefined): HealthStatusFilter {
	if (raw === undefined || raw.trim() === "") return "all";
	const normalized = raw.trim().toLowerCase();
	if (
		normalized === "all" ||
		normalized === "ready" ||
		normalized === "fair" ||
		normalized === "needs-work"
	) {
		return normalized;
	}
	throw new Error(`Invalid --status value: ${raw}. Expected all, ready, fair, or needs-work.`);
}

/**
 * Parses `--sort` for `mcphub health` (`score`, `name`, `category`, or `issues`).
 */
export function parseHealthSort(raw: string | undefined): HealthSortField {
	if (raw === undefined || raw.trim() === "") return "score";
	const normalized = raw.trim().toLowerCase();
	if (
		normalized === "score" ||
		normalized === "name" ||
		normalized === "category" ||
		normalized === "issues"
	) {
		return normalized;
	}
	throw new Error(`Invalid --sort value: ${raw}. Expected score, name, category, or issues.`);
}

/**
 * Parses a bounded 0-100 score threshold (`--min-score`, `--max-score`, `--fail-below`).
 */
export function parseScoreThreshold(raw: string | undefined, flagName: string): number | undefined {
	if (raw === undefined || raw.trim() === "") return undefined;
	const num = Number(raw);
	if (!Number.isInteger(num) || num < 0 || num > 100) {
		throw new Error(`Invalid ${flagName} value: ${raw}. Expected an integer between 0 and 100.`);
	}
	return num;
}

/**
 * Scores a single registry card's static metadata readiness from 0 to 100.
 */
export function evaluateServerHealth(server: RegistryServer): ServerHealthCheck {
	let score = 0;
	const issues: string[] = [];

	if (server.verified) {
		score += 20;
	} else {
		issues.push("unverified-card");
	}

	const desc = (server.description ?? "").trim();
	if (desc.length >= 20 && desc.length <= 200) {
		score += 15;
	} else if (desc.length >= 20) {
		score += 10;
		issues.push("description-over-200");
	} else {
		issues.push("description-too-short");
	}

	const uniqueTags = new Set(
		(server.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
	);
	if (uniqueTags.size >= 2) {
		score += 15;
	} else if (uniqueTags.size === 1) {
		score += 10;
		issues.push("single-tag");
	} else {
		issues.push("missing-tags");
	}

	const cfg = server.config;
	const isRemote = cfg?.type === "http" || cfg?.type === "sse";
	if (isRemote) {
		if (isHttpsUrl(cfg.url)) {
			score += 20;
		} else {
			issues.push("insecure-or-missing-url");
		}
	} else if (cfg?.command?.trim() && (cfg.args?.length ?? 0) > 0) {
		score += 20;
	} else if (cfg?.command?.trim()) {
		score += 10;
		issues.push("missing-config-args");
	} else {
		issues.push("missing-launch-config");
	}

	const hasIdentity =
		Boolean(server.package?.trim()) &&
		Boolean(server.source?.trim()) &&
		Boolean(server.author?.trim()) &&
		Boolean(server.category?.trim());
	if (hasIdentity) {
		score += 10;
	} else {
		issues.push("incomplete-package-metadata");
	}

	const hasRepo = isHttpsUrl(server.links?.repo);
	const hasDocs = isHttpsUrl(server.links?.docs);
	const hasHomepage = isHttpsUrl(server.links?.homepage);
	if (hasRepo) score += 10;
	else issues.push("missing-https-repo");
	if (hasDocs) score += 5;
	else issues.push("missing-https-docs");
	if (hasHomepage) score += 5;
	else issues.push("missing-https-homepage");

	const tier: HealthTier = score >= 90 ? "ready" : score >= 70 ? "fair" : "needs-work";

	return {
		name: server.name,
		category: server.category,
		source: server.source,
		verified: server.verified,
		score,
		tier,
		hasRepo,
		hasDocs,
		hasHomepage,
		issues,
	};
}

/**
 * Aggregates and filters registry metadata readiness across servers.
 */
export function buildHealthReport(
	servers: RegistryServer[],
	opts: HealthFilterOptions = {},
): HealthReport {
	const sources = new Set(parseCsvFilter(opts.source));
	const categories = new Set(parseCsvFilter(opts.category));
	const excludes = new Set(parseCsvFilter(opts.exclude));
	const status = opts.status ?? "all";
	const sortField = opts.sort ?? "score";
	const order: CategoryOrder = opts.order ?? (sortField === "score" ? "desc" : "asc");

	const filteredCards = servers.filter((server) => {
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

	let checked = filteredCards.map(evaluateServerHealth);

	if (status !== "all") {
		checked = checked.filter((item) => item.tier === status);
	}
	if (opts.minScore !== undefined) {
		checked = checked.filter((item) => item.score >= (opts.minScore as number));
	}
	if (opts.maxScore !== undefined) {
		checked = checked.filter((item) => item.score <= (opts.maxScore as number));
	}

	const dir = order === "asc" ? 1 : -1;
	checked.sort((a, b) => {
		let cmp = 0;
		if (sortField === "score") {
			cmp = a.score - b.score || a.issues.length - b.issues.length;
		} else if (sortField === "category") {
			cmp = a.category.localeCompare(b.category);
		} else if (sortField === "issues") {
			cmp = a.issues.length - b.issues.length || b.score - a.score;
		} else {
			cmp = a.name.localeCompare(b.name);
		}
		if (cmp !== 0) return cmp * dir;
		return a.name.localeCompare(b.name);
	});

	if (opts.top !== undefined) {
		checked = checked.slice(0, opts.top);
	}

	const totalServers = checked.length;
	const averageScore =
		totalServers > 0
			? Math.round((checked.reduce((sum, item) => sum + item.score, 0) / totalServers) * 10) / 10
			: 0;

	return {
		audit: {
			totalServers,
			averageScore,
			readyCount: checked.filter((item) => item.tier === "ready").length,
			fairCount: checked.filter((item) => item.tier === "fair").length,
			needsWorkCount: checked.filter((item) => item.tier === "needs-work").length,
			verifiedCount: checked.filter((item) => item.verified).length,
			missingDocsCount: checked.filter((item) => !item.hasDocs).length,
			missingHomepageCount: checked.filter((item) => !item.hasHomepage).length,
		},
		servers: checked,
	};
}

/**
 * Formats registry health report as aligned terminal table text.
 */
export function formatHealthTable(report: HealthReport): string {
	const { audit } = report;
	const lines: string[] = [
		`Registry Health (${audit.totalServers} servers, avg ${audit.averageScore}/100 | ready=${audit.readyCount}, fair=${audit.fairCount}, needs-work=${audit.needsWorkCount})`,
		"",
	];

	if (report.servers.length === 0) {
		lines.push("No servers matched your filters.");
		return lines.join("\n");
	}

	const nameW = Math.max(10, ...report.servers.map((s) => s.name.length));
	const catW = Math.max(10, ...report.servers.map((s) => s.category.length));
	const tierW = 10;
	lines.push(
		`${"Server".padEnd(nameW)}  ${"Category".padEnd(catW)}  Score  ${"Tier".padEnd(tierW)}  Issues`,
	);
	lines.push(`${"-".repeat(nameW)}  ${"-".repeat(catW)}  -----  ${"-".repeat(tierW)}  ------`);

	for (const item of report.servers) {
		const issueText = item.issues.length > 0 ? item.issues.join(", ") : "none";
		lines.push(
			`${item.name.padEnd(nameW)}  ${item.category.padEnd(catW)}  ${String(item.score).padStart(5)}  ${item.tier.padEnd(tierW)}  ${issueText}`,
		);
	}

	return lines.join("\n");
}

/**
 * Formats registry health report as GitHub-flavored Markdown.
 */
export function formatHealthMarkdown(
	report: HealthReport,
	options: { summaryOnly?: boolean } = {},
): string {
	const { audit } = report;
	const lines: string[] = [
		"## MCPHub Registry Health",
		"",
		`- **Servers:** \`${audit.totalServers}\` | **Average Score:** \`${audit.averageScore}/100\``,
		`- **Tiers:** \`ready=${audit.readyCount}\`, \`fair=${audit.fairCount}\`, \`needs-work=${audit.needsWorkCount}\``,
		`- **Coverage Gaps:** \`missingDocs=${audit.missingDocsCount}\`, \`missingHomepage=${audit.missingHomepageCount}\`, \`verified=${audit.verifiedCount}\``,
	];

	if (!options.summaryOnly && report.servers.length > 0) {
		lines.push("");
		lines.push("| Server | Category | Source | Score | Tier | Issues |");
		lines.push("| --- | --- | --- | --- | --- | --- |");
		for (const item of report.servers) {
			const issueText = item.issues.length > 0 ? item.issues.join(", ") : "none";
			lines.push(
				`| \`${escapeListMdCell(item.name)}\` | \`${escapeListMdCell(item.category)}\` | \`${escapeListMdCell(item.source)}\` | \`${item.score}\` | \`${item.tier}\` | ${escapeListMdCell(issueText)} |`,
			);
		}
	}

	return lines.join("\n");
}

export const healthCommand = defineCommand({
	meta: {
		name: "health",
		description: "Audit curated registry server cards for metadata completeness and link readiness",
	},
	args: {
		source: {
			type: "string",
			alias: "s",
			description: "Filter by comma-separated source (e.g. npm,pypi,remote)",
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
			description: "Only include verified registry servers",
		},
		"no-env": {
			type: "boolean",
			description: "Only include servers requiring no environment variables",
		},
		status: {
			type: "string",
			description: "Filter by health tier: all, ready, fair, or needs-work",
		},
		"min-score": {
			type: "string",
			description: "Minimum readiness score (0-100)",
		},
		"max-score": {
			type: "string",
			description: "Maximum readiness score (0-100)",
		},
		"fail-below": {
			type: "string",
			description: "Exit with code 1 if any matched server scores below this threshold (0-100)",
		},
		sort: {
			type: "string",
			description: "Sort servers by score, name, category, or issues",
		},
		order: {
			type: "string",
			description: "Sort order: asc or desc",
		},
		top: {
			type: "string",
			description: "Maximum number of servers to display",
		},
		limit: {
			type: "string",
			description: "Alias for --top",
		},
		"summary-only": {
			type: "boolean",
			description: "Emit only aggregate readiness counts",
		},
		format: {
			type: "string",
			description: "Output format: table, json, or markdown",
		},
		json: {
			type: "boolean",
			description: "Output health report as JSON",
		},
		markdown: {
			type: "boolean",
			description: "Output health report as Markdown",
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

		let status: HealthStatusFilter;
		let sortField: HealthSortField;
		let order: CategoryOrder | undefined;
		let minScore: number | undefined;
		let maxScore: number | undefined;
		let failBelow: number | undefined;
		let top: number | undefined;
		try {
			status = parseHealthStatus(args.status);
			sortField = parseHealthSort(args.sort);
			order = args.order ? parseCategoryOrder(args.order) : undefined;
			minScore = parseScoreThreshold(args["min-score"], "--min-score");
			maxScore = parseScoreThreshold(args["max-score"], "--max-score");
			failBelow = parseScoreThreshold(args["fail-below"], "--fail-below");
			top = parsePositiveLimit(args.top ?? args.limit);
		} catch (err) {
			logger.error(err instanceof Error ? err.message : String(err));
			process.exit(1);
		}

		const report = buildHealthReport(listAllServers(), {
			source: args.source,
			category: args.category,
			exclude: args.exclude,
			verifiedOnly: Boolean(args.verified),
			noEnvOnly: isNoEnvFlag(args),
			status,
			minScore,
			maxScore,
			sort: sortField,
			order,
			top,
		});

		const outputMode = args.json ? "json" : args.markdown ? "markdown" : formatRaw || "table";

		if (outputMode === "markdown") {
			const md = formatHealthMarkdown(report, {
				summaryOnly: Boolean(args["summary-only"]),
			});
			if (args.output) {
				const written = writeListOutputFile(args.output, `${md}\n`);
				logger.success(`Wrote health report to ${written}`);
			} else {
				console.log(md);
			}
		} else if (outputMode === "json") {
			const payload: Record<string, unknown> = {
				status,
				audit: report.audit,
			};
			if (!args["summary-only"]) {
				payload.servers = report.servers;
			}
			const serialized = JSON.stringify(payload, null, 2);
			if (args.output) {
				const written = writeListOutputFile(args.output, `${serialized}\n`);
				logger.success(`Wrote health report to ${written}`);
			} else {
				console.log(serialized);
			}
		} else if (args["summary-only"]) {
			logger.bold(
				`Registry Health (${report.audit.totalServers} servers, avg ${report.audit.averageScore}/100)`,
			);
			console.log(
				`Tiers: ready=${report.audit.readyCount} | fair=${report.audit.fairCount} | needs-work=${report.audit.needsWorkCount} | missingDocs=${report.audit.missingDocsCount} | missingHomepage=${report.audit.missingHomepageCount}`,
			);
		} else if (report.servers.length === 0) {
			logger.info("No servers matched your filters.");
		} else {
			const table = formatHealthTable(report);
			if (args.output) {
				const written = writeListOutputFile(args.output, `${table}\n`);
				logger.success(`Wrote health report to ${written}`);
			} else {
				const [header, ...rest] = table.split("\n");
				console.log(pc.bold(header));
				for (const line of rest) {
					console.log(line);
				}
			}
		}

		if (failBelow !== undefined && report.servers.some((item) => item.score < failBelow)) {
			process.exit(1);
		}
	},
});
