import { defineCommand } from "citty";
import pc from "picocolors";
import type { RegistryServer } from "../clients/types.js";
import { listAllServers } from "../core/registry-loader.js";
import { logger } from "../utils/logger.js";
import { type CategoryOrder, parseCategoryOrder, parseMinCount } from "./categories-command.js";
import {
	escapeListMdCell,
	isNoEnvFlag,
	parseCsvFilter,
	parsePositiveLimit,
	writeListOutputFile,
} from "./list-command.js";

export type LinkTypeFilter = "all" | "repo" | "docs" | "homepage";
export type LinkSortField = "count" | "domain" | "verified" | "repo" | "docs";

export interface DomainLinkSummary {
	domain: string;
	totalLinks: number;
	servers: number;
	repoCount: number;
	docsCount: number;
	homepageCount: number;
	verifiedServers: number;
	categories: string[];
	serverNames: string[];
}

export interface LinkCoverageAudit {
	totalServers: number;
	withRepo: number;
	withDocs: number;
	withHomepage: number;
	withAnyLink: number;
	missingRepoAndDocs: number;
	missingServers: string[];
}

export interface LinkFilterOptions {
	linkType?: LinkTypeFilter;
	domain?: string;
	category?: string;
	exclude?: string;
	sort?: LinkSortField;
	order?: CategoryOrder;
	limit?: number;
	minCount?: number;
	verifiedOnly?: boolean;
	noEnvOnly?: boolean;
}

/**
 * Parses `--link-type` (`all`, `repo`, `docs`, or `homepage`).
 */
export function parseLinkType(raw: string | undefined): LinkTypeFilter {
	if (raw === undefined || raw.trim() === "") return "all";
	const normalized = raw.trim().toLowerCase();
	if (
		normalized === "all" ||
		normalized === "repo" ||
		normalized === "docs" ||
		normalized === "homepage"
	) {
		return normalized;
	}
	throw new Error(`Invalid --link-type value: ${raw}. Expected all, repo, docs, or homepage.`);
}

/**
 * Parses `--sort` for `mcphub links` (`count`, `domain`, `verified`, `repo`, or `docs`).
 */
export function parseLinkSort(raw: string | undefined): LinkSortField {
	if (raw === undefined || raw.trim() === "") return "count";
	const normalized = raw.trim().toLowerCase();
	if (
		normalized === "count" ||
		normalized === "domain" ||
		normalized === "verified" ||
		normalized === "repo" ||
		normalized === "docs"
	) {
		return normalized;
	}
	throw new Error(`Invalid --sort value: ${raw}. Expected count, domain, verified, repo, or docs.`);
}

/**
 * Extracts normalized lowercase hostname from a URL string (returns `"invalid-url"` if malformed).
 */
export function extractUrlDomain(rawUrl: string): string {
	try {
		return new URL(rawUrl.trim()).hostname.toLowerCase().replace(/^www\./, "");
	} catch {
		return "invalid-url";
	}
}

/**
 * Computes link coverage metrics (`repo`, `docs`, `homepage`, missing servers) across curated registry servers.
 */
export function auditServerLinkCoverage(servers: RegistryServer[]): LinkCoverageAudit {
	let withRepo = 0;
	let withDocs = 0;
	let withHomepage = 0;
	let withAnyLink = 0;
	const missingServers: string[] = [];

	for (const server of servers) {
		const repo = server.links?.repo?.trim();
		const docs = server.links?.docs?.trim();
		const homepage = server.links?.homepage?.trim();
		if (repo) withRepo += 1;
		if (docs) withDocs += 1;
		if (homepage) withHomepage += 1;
		if (repo || docs || homepage) {
			withAnyLink += 1;
		}
		if (!repo && !docs) {
			missingServers.push(server.name);
		}
	}

	return {
		totalServers: servers.length,
		withRepo,
		withDocs,
		withHomepage,
		withAnyLink,
		missingRepoAndDocs: missingServers.length,
		missingServers: missingServers.sort((a, b) => a.localeCompare(b)),
	};
}

/**
 * Aggregates outbound server URLs grouped by domain across `repo`, `docs`, and `homepage` fields.
 */
export function summarizeServerLinks(
	servers: RegistryServer[],
	linkType: LinkTypeFilter = "all",
): DomainLinkSummary[] {
	const groups = new Map<
		string,
		{
			totalLinks: number;
			repoCount: number;
			docsCount: number;
			homepageCount: number;
			verifiedServerNames: Set<string>;
			categories: Set<string>;
			serverNames: Set<string>;
		}
	>();

	const record = (domain: string, kind: "repo" | "docs" | "homepage", server: RegistryServer) => {
		let entry = groups.get(domain);
		if (!entry) {
			entry = {
				totalLinks: 0,
				repoCount: 0,
				docsCount: 0,
				homepageCount: 0,
				verifiedServerNames: new Set<string>(),
				categories: new Set<string>(),
				serverNames: new Set<string>(),
			};
			groups.set(domain, entry);
		}
		entry.totalLinks += 1;
		if (kind === "repo") entry.repoCount += 1;
		if (kind === "docs") entry.docsCount += 1;
		if (kind === "homepage") entry.homepageCount += 1;
		entry.serverNames.add(server.name);
		if (server.verified) entry.verifiedServerNames.add(server.name);
		entry.categories.add(server.category || "other");
	};

	for (const server of servers) {
		const repo = server.links?.repo?.trim();
		const docs = server.links?.docs?.trim();
		const homepage = server.links?.homepage?.trim();

		if (repo && (linkType === "all" || linkType === "repo")) {
			record(extractUrlDomain(repo), "repo", server);
		}
		if (docs && (linkType === "all" || linkType === "docs")) {
			record(extractUrlDomain(docs), "docs", server);
		}
		if (homepage && (linkType === "all" || linkType === "homepage")) {
			record(extractUrlDomain(homepage), "homepage", server);
		}
	}

	return [...groups.entries()]
		.map(([domain, data]) => ({
			domain,
			totalLinks: data.totalLinks,
			servers: data.serverNames.size,
			repoCount: data.repoCount,
			docsCount: data.docsCount,
			homepageCount: data.homepageCount,
			verifiedServers: data.verifiedServerNames.size,
			categories: [...data.categories].sort((a, b) => a.localeCompare(b)),
			serverNames: [...data.serverNames].sort((a, b) => a.localeCompare(b)),
		}))
		.sort((a, b) => b.totalLinks - a.totalLinks || a.domain.localeCompare(b.domain));
}

/**
 * Applies domain, exclusion, minimum-count, sort, and limit filters to domain link summaries.
 */
export function filterAndSortDomains(
	domains: DomainLinkSummary[],
	opts: LinkFilterOptions = {},
): DomainLinkSummary[] {
	const domainAllow = new Set(parseCsvFilter(opts.domain));
	const excluded = new Set(parseCsvFilter(opts.exclude));
	let items = domains.filter((item) => {
		if (domainAllow.size > 0 && !domainAllow.has(item.domain.toLowerCase())) {
			return false;
		}
		if (excluded.has(item.domain.toLowerCase())) return false;
		if (opts.minCount !== undefined && item.totalLinks < opts.minCount) {
			return false;
		}
		return true;
	});

	const sortField: LinkSortField = opts.sort ?? "count";
	const order: CategoryOrder = opts.order ?? (sortField === "domain" ? "asc" : "desc");
	const dir = order === "asc" ? 1 : -1;

	items = [...items].sort((a, b) => {
		let cmp = 0;
		switch (sortField) {
			case "domain":
				cmp = a.domain.localeCompare(b.domain);
				break;
			case "verified":
				cmp = a.verifiedServers - b.verifiedServers;
				break;
			case "repo":
				cmp = a.repoCount - b.repoCount;
				break;
			case "docs":
				cmp = a.docsCount - b.docsCount;
				break;
			default:
				cmp = a.totalLinks - b.totalLinks;
				break;
		}
		if (cmp !== 0) return cmp * dir;
		return a.domain.localeCompare(b.domain);
	});

	if (opts.limit !== undefined && opts.limit > 0) {
		items = items.slice(0, opts.limit);
	}
	return items;
}

/**
 * Formats link coverage audit & domain aggregation as Markdown.
 */
export function formatLinksMarkdown(
	domains: DomainLinkSummary[],
	audit: LinkCoverageAudit,
	options: { summaryOnly?: boolean } = {},
): string {
	const totalLinks = domains.reduce((sum, item) => sum + item.totalLinks, 0);
	const lines: string[] = [
		"## MCPHub Registry Links",
		"",
		`- **Servers:** \`${audit.totalServers}\` | **Repo Links:** \`${audit.withRepo}\` | **Docs Links:** \`${audit.withDocs}\` | **Homepage Links:** \`${audit.withHomepage}\` | **Missing Repo & Docs:** \`${audit.missingRepoAndDocs}\``,
		`- **Domains:** \`${domains.length}\` | **Total Links:** \`${totalLinks}\``,
	];

	if (!options.summaryOnly && domains.length > 0) {
		lines.push(
			"",
			"| Domain | Links | Servers | Repo | Docs | Verified | Categories |",
			"|---|---:|---:|---:|---:|---:|---|",
		);
		for (const item of domains) {
			lines.push(
				`| \`${escapeListMdCell(item.domain)}\` | \`${item.totalLinks}\` | \`${item.servers}\` | \`${item.repoCount}\` | \`${item.docsCount}\` | \`${item.verifiedServers}\` | ${escapeListMdCell(item.categories.join(", "))} |`,
			);
		}
	}

	return lines.join("\n");
}

function prefilterServers(servers: RegistryServer[], opts: LinkFilterOptions): RegistryServer[] {
	const categories = new Set(parseCsvFilter(opts.category));
	const excluded = new Set(parseCsvFilter(opts.exclude));
	return servers.filter((server) => {
		if (opts.verifiedOnly && !server.verified) return false;
		if (opts.noEnvOnly && Object.keys(server.config.env ?? {}).length > 0) {
			return false;
		}
		if (categories.size > 0 && !categories.has((server.category || "").toLowerCase())) {
			return false;
		}
		if (excluded.has(server.name.toLowerCase())) return false;
		return true;
	});
}

export const linksCommand = defineCommand({
	meta: {
		name: "links",
		description: "Summarize and audit registry server repository, docs, and homepage links",
	},
	args: {
		"link-type": {
			type: "string",
			description: "Filter link field: all, repo, docs, or homepage",
		},
		domain: {
			type: "string",
			description: "Comma-separated host domains to keep (e.g., github.com)",
		},
		category: {
			type: "string",
			description: "Comma-separated categories to include before summarizing",
		},
		exclude: {
			type: "string",
			description: "Comma-separated domains or server names to exclude",
		},
		verified: {
			type: "boolean",
			description: "Only include verified servers",
		},
		"no-env": {
			type: "boolean",
			description: "Only include zero-secret servers",
		},
		"missing-only": {
			type: "boolean",
			description: "Show servers missing both repo and docs URLs",
		},
		sort: {
			type: "string",
			description: "Sort domains by count, domain, verified, repo, or docs",
		},
		order: {
			type: "string",
			description: "Sort order: asc or desc",
		},
		limit: {
			type: "string",
			description: "Maximum number of domains to show",
		},
		"min-count": {
			type: "string",
			description: "Minimum total links required to include a domain",
		},
		json: {
			type: "boolean",
			description: "Output JSON format",
		},
		markdown: {
			type: "boolean",
			description: "Output Markdown report",
		},
		"summary-only": {
			type: "boolean",
			description: "Output summary totals without domain rows",
		},
		output: {
			type: "string",
			alias: "o",
			description: "Write JSON or Markdown report to file path",
		},
	},
	async run({ args }) {
		if (args.json && args.markdown) {
			logger.error("Choose either --json or --markdown (not both at the same time).");
			process.exit(1);
		}

		let linkType: LinkTypeFilter;
		let sortField: LinkSortField;
		let order: CategoryOrder | undefined;
		let limit: number | undefined;
		let minCount: number | undefined;

		try {
			linkType = parseLinkType(args["link-type"]);
			sortField = parseLinkSort(args.sort);
			order = parseCategoryOrder(args.order);
			limit = parsePositiveLimit(args.limit);
			minCount = parseMinCount(args["min-count"]);
		} catch (err) {
			logger.error(err instanceof Error ? err.message : String(err));
			process.exit(1);
		}

		const noEnvOnly = isNoEnvFlag(args);
		const scopedServers = prefilterServers(listAllServers(), {
			category: args.category,
			exclude: args.exclude,
			verifiedOnly: Boolean(args.verified),
			noEnvOnly,
		});

		const audit = auditServerLinkCoverage(scopedServers);
		const summarized = summarizeServerLinks(scopedServers, linkType);
		const domains = filterAndSortDomains(summarized, {
			linkType,
			domain: args.domain,
			exclude: args.exclude,
			sort: sortField,
			order,
			limit,
			minCount,
		});

		const missingOnly = Boolean(args["missing-only"]);

		if (args.markdown) {
			const md = missingOnly
				? [
						"## MCPHub Servers Missing Repo & Docs Links",
						"",
						`- **Missing Count:** \`${audit.missingRepoAndDocs}\` / \`${audit.totalServers}\``,
						...(audit.missingServers.length > 0 && !args["summary-only"]
							? audit.missingServers.map((name) => `- \`${name}\``)
							: []),
					].join("\n")
				: formatLinksMarkdown(domains, audit, {
						summaryOnly: Boolean(args["summary-only"]),
					});
			if (args.output) {
				const written = writeListOutputFile(args.output, `${md}\n`);
				logger.success(`Wrote link report to ${written}`);
			} else {
				console.log(md);
			}
			return;
		}

		if (args.json) {
			const payload: Record<string, unknown> = {
				linkType,
				totalDomains: domains.length,
				totalLinks: domains.reduce((sum, item) => sum + item.totalLinks, 0),
				coverage: {
					totalServers: audit.totalServers,
					withRepo: audit.withRepo,
					withDocs: audit.withDocs,
					withHomepage: audit.withHomepage,
					withAnyLink: audit.withAnyLink,
					missingRepoAndDocs: audit.missingRepoAndDocs,
				},
			};
			if (!args["summary-only"]) {
				if (missingOnly) {
					payload.missingServers = audit.missingServers;
				} else {
					payload.domains = domains;
				}
			}
			const serialized = JSON.stringify(payload, null, 2);
			if (args.output) {
				const written = writeListOutputFile(args.output, `${serialized}\n`);
				logger.success(`Wrote link report to ${written}`);
			} else {
				console.log(serialized);
			}
			return;
		}

		logger.bold(`Registry Links (${audit.totalServers} servers scoped)`);
		console.log(
			`Coverage: ${audit.withRepo} repo | ${audit.withDocs} docs | ${audit.withHomepage} homepage | ${audit.missingRepoAndDocs} missing repo+docs`,
		);
		if (args["summary-only"]) return;

		if (missingOnly) {
			if (audit.missingServers.length === 0) {
				logger.info("All scoped servers define a repo or docs link.");
				return;
			}
			for (const name of audit.missingServers) {
				console.log(`  - ${pc.yellow(name)}`);
			}
			return;
		}

		if (domains.length === 0) {
			logger.info("No link domains matched your filters.");
			return;
		}

		for (const item of domains) {
			console.log(
				`  ${pc.cyan(item.domain.padEnd(28))} ${String(item.totalLinks).padStart(3)} links  (${item.servers} servers, ${item.repoCount} repo, ${item.docsCount} docs)`,
			);
		}
	},
});
