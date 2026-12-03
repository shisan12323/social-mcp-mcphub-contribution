import { defineCommand } from "citty";
import pc from "picocolors";
import { getAllClients } from "../clients/client-detector.js";
import type { ClientHandler, ClientType, RegistryServer } from "../clients/types.js";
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

export type ClientSortField = "count" | "name" | "verified" | "stars" | "configured";
export type ClientOrder = "asc" | "desc";

export interface ClientSummary {
	client: ClientType;
	displayName: string;
	installed: boolean;
	configuredCount: number;
	configuredServers: string[];
	compatibleCount: number;
	verifiedCount: number;
	stars: number;
	categories: string[];
	servers: string[];
}

export interface ClientFilterOptions {
	query?: string;
	category?: string;
	sort?: ClientSortField;
	order?: ClientOrder;
	limit?: number;
	minCount?: number;
	excludeClient?: string;
	onlyInstalled?: boolean;
}

/**
 * Parses `--sort` for `mcphub clients` (`count`, `name`, `verified`, `stars`, or `configured`).
 */
export function parseClientSort(raw: string | undefined): ClientSortField {
	if (raw === undefined || raw.trim() === "") return "count";
	const normalized = raw.trim().toLowerCase();
	if (
		normalized === "count" ||
		normalized === "name" ||
		normalized === "verified" ||
		normalized === "stars" ||
		normalized === "configured"
	) {
		return normalized;
	}
	throw new Error(
		`Invalid --sort value: ${raw}. Expected count, name, verified, stars, or configured.`,
	);
}

/**
 * Checks whether an AI client supports a given registry server transport entry.
 */
export function isClientCompatibleWithServer(client: ClientType, server: RegistryServer): boolean {
	const transport = server.config.type ?? (server.config.url ? "http" : "stdio");
	if (transport === "stdio") return true;
	// All built-in MCPHub clients except legacy stdio-only configs support HTTP/SSE or bridged stdio
	return client.length > 0;
}

/**
 * Aggregates compatible registry servers and local installation state across AI clients.
 */
export function summarizeSupportedClients(
	servers: RegistryServer[],
	handlers: ClientHandler[] = getAllClients(),
): ClientSummary[] {
	return handlers.map((handler) => {
		const compatible = servers.filter((s) => isClientCompatibleWithServer(handler.type, s));
		const categories = new Set<string>();
		const serverNames = new Set<string>();
		let verifiedCount = 0;
		let stars = 0;

		for (const server of compatible) {
			if (server.verified) verifiedCount += 1;
			const rawStars = (server as RegistryServer & { stars?: unknown }).stars;
			if (typeof rawStars === "number") stars += rawStars;
			categories.add(server.category || "other");
			serverNames.add(server.name);
		}

		let installed = false;
		let configuredServers: string[] = [];
		try {
			installed = handler.isInstalled();
			if (installed) {
				configuredServers = Object.keys(handler.listServers()).sort((a, b) => a.localeCompare(b));
			}
		} catch {
			installed = false;
			configuredServers = [];
		}

		return {
			client: handler.type,
			displayName: handler.displayName,
			installed,
			configuredCount: configuredServers.length,
			configuredServers,
			compatibleCount: compatible.length,
			verifiedCount,
			stars,
			categories: Array.from(categories).sort((a, b) => a.localeCompare(b)),
			servers: Array.from(serverNames).sort((a, b) => a.localeCompare(b)),
		};
	});
}

/**
 * Filters and sorts client summaries by query, category, exclusions, installation status, and limit.
 */
export function filterAndSortClients(
	clients: ClientSummary[],
	opts: ClientFilterOptions = {},
): ClientSummary[] {
	const excluded = new Set(parseCsvFilter(opts.excludeClient));
	const categories = new Set(parseCsvFilter(opts.category));
	const query = opts.query?.trim().toLowerCase();

	let items = clients.filter((item) => {
		if (excluded.size > 0 && excluded.has(item.client.toLowerCase())) {
			return false;
		}
		if (opts.onlyInstalled && !item.installed) {
			return false;
		}
		if (opts.minCount !== undefined && item.compatibleCount < opts.minCount) {
			return false;
		}
		if (categories.size > 0 && !item.categories.some((cat) => categories.has(cat.toLowerCase()))) {
			return false;
		}
		if (
			query &&
			!item.client.toLowerCase().includes(query) &&
			!item.displayName.toLowerCase().includes(query) &&
			!item.configuredServers.some((srv) => srv.toLowerCase().includes(query))
		) {
			return false;
		}
		return true;
	});

	const sortBy = opts.sort ?? "count";
	const asc = opts.order ? opts.order === "asc" : sortBy === "name";
	items = [...items].sort((a, b) => {
		if (sortBy === "configured") {
			const cfgDiff = asc
				? a.configuredCount - b.configuredCount
				: b.configuredCount - a.configuredCount;
			return cfgDiff || a.client.localeCompare(b.client);
		}
		if (sortBy === "count") {
			const diff = asc
				? a.compatibleCount - b.compatibleCount
				: b.compatibleCount - a.compatibleCount;
			return diff || b.configuredCount - a.configuredCount || a.client.localeCompare(b.client);
		}
		if (sortBy === "verified") {
			const verDiff = asc ? a.verifiedCount - b.verifiedCount : b.verifiedCount - a.verifiedCount;
			return verDiff || a.client.localeCompare(b.client);
		}
		if (sortBy === "stars") {
			const starDiff = asc ? a.stars - b.stars : b.stars - a.stars;
			return starDiff || a.client.localeCompare(b.client);
		}
		return asc ? a.client.localeCompare(b.client) : b.client.localeCompare(a.client);
	});

	if (opts.limit !== undefined) {
		return items.slice(0, opts.limit);
	}
	return items;
}

/**
 * Formats client summaries as a GitHub-Flavored Markdown report.
 */
export function formatClientsMarkdown(
	clients: ClientSummary[],
	options: { summaryOnly?: boolean } = {},
): string {
	const installedTotal = clients.filter((c) => c.installed).length;
	const configuredTotal = clients.reduce((sum, c) => sum + c.configuredCount, 0);
	const lines: string[] = [
		"## MCPHub Supported AI Clients",
		"",
		`- **Supported Clients:** \`${clients.length}\``,
		`- **Installed Clients:** \`${installedTotal}\``,
		`- **Configured Server Bindings:** \`${configuredTotal}\``,
		"",
	];

	if (options.summaryOnly) {
		return `${lines.join("\n")}\n`;
	}

	if (clients.length === 0) {
		lines.push("_No AI clients matched the specified filters._", "");
		return `${lines.join("\n")}\n`;
	}

	lines.push(
		"| Client | Display Name | Installed | Configured | Compatible | Verified |",
		"|---|---|---|---|---|---|",
	);
	for (const item of clients) {
		lines.push(
			`| \`${escapeListMdCell(item.client)}\` | ${escapeListMdCell(item.displayName)} | ${item.installed ? "yes" : "no"} | \`${item.configuredCount}\` | \`${item.compatibleCount}\` | \`${item.verifiedCount}\` |`,
		);
	}
	lines.push("");
	return `${lines.join("\n")}\n`;
}

export const clientsCommand = defineCommand({
	meta: {
		name: "clients",
		description:
			"Inspect supported AI clients, local detection status, and compatible registry servers",
	},
	args: {
		search: {
			type: "string",
			alias: "q",
			description: "Filter clients by client ID, display name, or configured server name",
		},
		category: {
			type: "string",
			alias: "c",
			description: "Scope compatible registry server counts by comma-separated categories",
		},
		verified: {
			type: "boolean",
			description: "Count only verified registry servers",
			default: false,
		},
		"no-env": {
			type: "boolean",
			description: "Count only registry servers with zero required environment variables",
			default: false,
		},
		installed: {
			type: "boolean",
			description: "Show only AI clients detected on this machine",
			default: false,
		},
		"min-count": {
			type: "string",
			description: "Include only clients with at least N compatible registry servers",
		},
		exclude: {
			type: "string",
			description: "Comma-separated client IDs to exclude",
		},
		sort: {
			type: "string",
			description: "Sort clients by: count, name, verified, stars, configured (default: count)",
		},
		order: {
			type: "string",
			description: "Sort direction: asc or desc (default: asc for name, desc for numeric fields)",
		},
		limit: {
			type: "string",
			alias: "n",
			description: "Limit maximum number of clients displayed",
		},
		json: {
			type: "boolean",
			description: "Output results as JSON",
			default: false,
		},
		markdown: {
			type: "boolean",
			description: "Output Markdown client compatibility report",
			default: false,
		},
		"summary-only": {
			type: "boolean",
			description: "Output only aggregate client and installation counts",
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
		let sortField: ClientSortField;
		let orderField: ClientOrder | undefined;
		let limitCount: number | undefined;
		let minCount: number | undefined;
		try {
			sortField = parseClientSort(args.sort as string | undefined);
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

		const clients = filterAndSortClients(summarizeSupportedClients(scoped), {
			query: (args.search as string | undefined) || undefined,
			sort: sortField,
			order: orderField,
			limit: limitCount,
			minCount,
			excludeClient: args.exclude as string | undefined,
			onlyInstalled: Boolean(args.installed),
		});
		const installedClients = clients.filter((c) => c.installed).length;
		const totalConfigured = clients.reduce((sum, c) => sum + c.configuredCount, 0);

		if (asMarkdown) {
			const md = formatClientsMarkdown(clients, { summaryOnly });
			if (outputPath) {
				const written = writeListOutputFile(outputPath, md);
				console.log(`\n${pc.green("✓")} Client Markdown report written to ${pc.cyan(written)}\n`);
			} else {
				process.stdout.write(md);
			}
			return;
		}

		if (asJson || summaryOnly) {
			const payload = summaryOnly
				? {
						totalClients: clients.length,
						installedClients,
						totalConfigured,
					}
				: {
						totalClients: clients.length,
						installedClients,
						totalConfigured,
						clients,
					};
			const jsonText = JSON.stringify(payload, null, 2);
			if (outputPath) {
				const written = writeListOutputFile(outputPath, jsonText);
				if (!asJson) {
					console.log(`\n${pc.green("✓")} Client summary report written to ${pc.cyan(written)}\n`);
				} else {
					console.log(jsonText);
				}
			} else {
				console.log(jsonText);
			}
			return;
		}

		if (outputPath) {
			const md = formatClientsMarkdown(clients);
			const written = writeListOutputFile(outputPath, md);
			console.log(`\n${pc.green("✓")} Client Markdown report written to ${pc.cyan(written)}\n`);
			return;
		}

		console.log(
			`\n${pc.bold("Supported AI Clients")} (${clients.length} total, ${installedClients} installed)\n`,
		);
		for (const item of clients) {
			const badge = item.installed ? pc.green("installed") : pc.dim("not installed");
			console.log(
				`  ${pc.bold(pc.cyan(item.client.padEnd(16)))} ${item.displayName.padEnd(18)} ${badge.padEnd(20)} configured=${item.configuredCount} compatible=${item.compatibleCount}`,
			);
		}
		console.log();
	},
});
