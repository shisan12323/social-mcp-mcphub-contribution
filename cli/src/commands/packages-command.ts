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

export type PackageKindFilter = "all" | "scoped" | "unscoped";
export type PackageSortField = "count" | "name" | "source" | "verified";

export interface PackageRuntimeSummary {
	runtime: string;
	servers: number;
	verifiedServers: number;
	sources: string[];
}

export interface PackageScopeSummary {
	scope: string;
	servers: number;
	uniquePackages: number;
	verifiedServers: number;
	sources: string[];
	categories: string[];
}

export interface PackageSpecSummary {
	packageName: string;
	scope: string | null;
	source: string;
	runtime: string;
	servers: number;
	verifiedServers: number;
	categories: string[];
	serverNames: string[];
}

export interface PackagesAudit {
	totalServers: number;
	uniquePackages: number;
	scopedPackages: number;
	unscopedPackages: number;
	duplicatePackages: number;
}

export interface PackagesReport {
	audit: PackagesAudit;
	scopes: PackageScopeSummary[];
	runtimes: PackageRuntimeSummary[];
	packages: PackageSpecSummary[];
}

export interface PackageFilterOptions {
	source?: string;
	category?: string;
	exclude?: string;
	kind?: PackageKindFilter;
	scopedOnly?: boolean;
	duplicatesOnly?: boolean;
	verifiedOnly?: boolean;
	noEnvOnly?: boolean;
	sort?: PackageSortField;
	order?: CategoryOrder;
	top?: number;
}

/**
 * Parses `--kind` (`all`, `scoped`, or `unscoped`).
 */
export function parsePackageKind(raw: string | undefined): PackageKindFilter {
	if (raw === undefined || raw.trim() === "") return "all";
	const normalized = raw.trim().toLowerCase();
	if (normalized === "all" || normalized === "scoped" || normalized === "unscoped") {
		return normalized;
	}
	throw new Error(`Invalid --kind value: ${raw}. Expected all, scoped, or unscoped.`);
}

/**
 * Parses `--sort` for `mcphub packages` (`count`, `name`, `source`, or `verified`).
 */
export function parsePackageSort(raw: string | undefined): PackageSortField {
	if (raw === undefined || raw.trim() === "") return "count";
	const normalized = raw.trim().toLowerCase();
	if (
		normalized === "count" ||
		normalized === "name" ||
		normalized === "source" ||
		normalized === "verified"
	) {
		return normalized;
	}
	throw new Error(`Invalid --sort value: ${raw}. Expected count, name, source, or verified.`);
}

/**
 * Extracts `@scope` from a scoped package name (e.g. `@modelcontextprotocol/server-git` -> `@modelcontextprotocol`).
 */
export function extractPackageScope(packageName: string): string | null {
	const trimmed = packageName.trim();
	if (!trimmed.startsWith("@")) return null;
	const slash = trimmed.indexOf("/");
	if (slash <= 1) return null;
	return trimmed.slice(0, slash).toLowerCase();
}

/**
 * Resolves the execution runtime label (`npx`, `uvx`, `node`, `docker`, `remote`, etc.) from a server entry.
 */
export function resolvePackageRuntime(server: RegistryServer): string {
	const cmd = server.config.command?.trim();
	if (cmd) return cmd.toLowerCase();
	if (server.config.url) return "remote";
	return "unknown";
}

function prefilterPackageServers(
	servers: RegistryServer[],
	opts: PackageFilterOptions,
): RegistryServer[] {
	const sources = new Set(parseCsvFilter(opts.source));
	const categories = new Set(parseCsvFilter(opts.category));
	const excluded = new Set(parseCsvFilter(opts.exclude));

	return servers.filter((server) => {
		if (opts.verifiedOnly && !server.verified) return false;
		if (opts.noEnvOnly && Object.keys(server.config.env ?? {}).length > 0) return false;
		if (sources.size > 0 && !sources.has((server.source || "").toLowerCase())) return false;
		if (categories.size > 0 && !categories.has((server.category || "").toLowerCase())) {
			return false;
		}
		if (excluded.has(server.name.toLowerCase())) return false;
		return true;
	});
}

/**
 * Builds package, scope, and runtime aggregation metrics across curated registry servers.
 */
export function buildPackagesReport(
	servers: RegistryServer[],
	opts: PackageFilterOptions = {},
): PackagesReport {
	const scopedServers = prefilterPackageServers(servers, opts);
	const effectiveKind: PackageKindFilter = opts.scopedOnly ? "scoped" : (opts.kind ?? "all");

	const pkgMap = new Map<
		string,
		{
			packageName: string;
			scope: string | null;
			source: string;
			runtime: string;
			servers: number;
			verifiedServers: number;
			categories: Set<string>;
			serverNames: string[];
		}
	>();

	for (const server of scopedServers) {
		const pkgName = (server.package || server.name).trim();
		const scope = extractPackageScope(pkgName);
		if (effectiveKind === "scoped" && !scope) continue;
		if (effectiveKind === "unscoped" && scope) continue;

		const source = (server.source || "unknown").toLowerCase();
		const runtime = resolvePackageRuntime(server);
		const key = `${source}\0${pkgName.toLowerCase()}`;
		let entry = pkgMap.get(key);
		if (!entry) {
			entry = {
				packageName: pkgName,
				scope,
				source,
				runtime,
				servers: 0,
				verifiedServers: 0,
				categories: new Set<string>(),
				serverNames: [],
			};
			pkgMap.set(key, entry);
		}
		entry.servers += 1;
		if (server.verified) entry.verifiedServers += 1;
		if (server.category) entry.categories.add(server.category.toLowerCase());
		entry.serverNames.push(server.name);
	}

	let packages: PackageSpecSummary[] = Array.from(pkgMap.values()).map((entry) => ({
		packageName: entry.packageName,
		scope: entry.scope,
		source: entry.source,
		runtime: entry.runtime,
		servers: entry.servers,
		verifiedServers: entry.verifiedServers,
		categories: Array.from(entry.categories).sort(),
		serverNames: [...entry.serverNames].sort(),
	}));

	const scopedCount = packages.filter((p) => p.scope !== null).length;
	const unscopedCount = packages.length - scopedCount;
	const duplicateCount = packages.filter((p) => p.servers > 1).length;
	const matchedServerCount = packages.reduce((sum, p) => sum + p.servers, 0);

	const scopeMap = new Map<
		string,
		{
			servers: number;
			packages: Set<string>;
			verifiedServers: number;
			sources: Set<string>;
			categories: Set<string>;
		}
	>();
	const runtimeMap = new Map<
		string,
		{
			servers: number;
			verifiedServers: number;
			sources: Set<string>;
		}
	>();

	for (const pkg of packages) {
		const scopeKey = pkg.scope ?? "(unscoped)";
		let scopeEntry = scopeMap.get(scopeKey);
		if (!scopeEntry) {
			scopeEntry = {
				servers: 0,
				packages: new Set<string>(),
				verifiedServers: 0,
				sources: new Set<string>(),
				categories: new Set<string>(),
			};
			scopeMap.set(scopeKey, scopeEntry);
		}
		scopeEntry.servers += pkg.servers;
		scopeEntry.packages.add(pkg.packageName.toLowerCase());
		scopeEntry.verifiedServers += pkg.verifiedServers;
		scopeEntry.sources.add(pkg.source);
		for (const cat of pkg.categories) scopeEntry.categories.add(cat);

		let rtEntry = runtimeMap.get(pkg.runtime);
		if (!rtEntry) {
			rtEntry = { servers: 0, verifiedServers: 0, sources: new Set<string>() };
			runtimeMap.set(pkg.runtime, rtEntry);
		}
		rtEntry.servers += pkg.servers;
		rtEntry.verifiedServers += pkg.verifiedServers;
		rtEntry.sources.add(pkg.source);
	}

	if (opts.duplicatesOnly) {
		packages = packages.filter((p) => p.servers > 1);
	}

	const sortField = opts.sort ?? "count";
	const order: CategoryOrder =
		opts.order ?? (sortField === "name" || sortField === "source" ? "asc" : "desc");
	const dir = order === "asc" ? 1 : -1;

	packages.sort((a, b) => {
		let cmp = 0;
		if (sortField === "name") {
			cmp = a.packageName.localeCompare(b.packageName);
		} else if (sortField === "source") {
			cmp = a.source.localeCompare(b.source);
		} else if (sortField === "verified") {
			cmp = a.verifiedServers - b.verifiedServers;
		} else {
			cmp = a.servers - b.servers;
		}
		if (cmp !== 0) return cmp * dir;
		return a.packageName.localeCompare(b.packageName);
	});

	if (opts.top !== undefined && opts.top > 0) {
		packages = packages.slice(0, opts.top);
	}

	const scopes: PackageScopeSummary[] = Array.from(scopeMap.entries())
		.map(([scope, data]) => ({
			scope,
			servers: data.servers,
			uniquePackages: data.packages.size,
			verifiedServers: data.verifiedServers,
			sources: Array.from(data.sources).sort(),
			categories: Array.from(data.categories).sort(),
		}))
		.sort((a, b) => b.servers - a.servers || a.scope.localeCompare(b.scope));

	const runtimes: PackageRuntimeSummary[] = Array.from(runtimeMap.entries())
		.map(([runtime, data]) => ({
			runtime,
			servers: data.servers,
			verifiedServers: data.verifiedServers,
			sources: Array.from(data.sources).sort(),
		}))
		.sort((a, b) => b.servers - a.servers || a.runtime.localeCompare(b.runtime));

	return {
		audit: {
			totalServers: matchedServerCount,
			uniquePackages: scopedCount + unscopedCount,
			scopedPackages: scopedCount,
			unscopedPackages: unscopedCount,
			duplicatePackages: duplicateCount,
		},
		scopes,
		runtimes,
		packages,
	};
}

/**
 * Formats package distribution metrics as a human-readable terminal table.
 */
export function formatPackagesTable(report: PackagesReport): string {
	const lines: string[] = [
		`Registry Packages (${report.audit.totalServers} servers, ${report.audit.uniquePackages} unique packages)`,
		`Scopes: ${report.audit.scopedPackages} scoped | ${report.audit.unscopedPackages} unscoped | ${report.audit.duplicatePackages} shared`,
	];
	if (report.runtimes.length > 0) {
		const rtList = report.runtimes.map((r) => `${r.runtime}=${r.servers}`).join(", ");
		lines.push(`Runtimes: ${rtList}`);
	}
	for (const item of report.packages) {
		lines.push(
			`  ${item.packageName.padEnd(38)} ${item.source.padEnd(8)} ${item.runtime.padEnd(8)} ${String(item.servers).padStart(2)}x (${item.serverNames.join(", ")})`,
		);
	}
	return lines.join("\n");
}

/**
 * Formats package & runtime aggregation report as Markdown.
 */
export function formatPackagesMarkdown(
	report: PackagesReport,
	options: { summaryOnly?: boolean } = {},
): string {
	const lines: string[] = [
		"## MCPHub Registry Packages",
		"",
		`- **Servers:** \`${report.audit.totalServers}\` | **Unique Packages:** \`${report.audit.uniquePackages}\` | **Scoped:** \`${report.audit.scopedPackages}\` | **Unscoped:** \`${report.audit.unscopedPackages}\` | **Shared:** \`${report.audit.duplicatePackages}\``,
	];

	if (report.runtimes.length > 0) {
		const rtSummary = report.runtimes
			.map((r) => `\`${escapeListMdCell(r.runtime)}\`: ${r.servers}`)
			.join(" | ");
		lines.push(`- **Runtimes:** ${rtSummary}`);
	}

	if (!options.summaryOnly && report.packages.length > 0) {
		lines.push(
			"",
			"| Package | Source | Runtime | Servers | Verified | Categories |",
			"|---|---|---|---:|---:|---|",
		);
		for (const item of report.packages) {
			lines.push(
				`| \`${escapeListMdCell(item.packageName)}\` | \`${escapeListMdCell(item.source)}\` | \`${escapeListMdCell(item.runtime)}\` | \`${item.servers}\` | \`${item.verifiedServers}\` | ${escapeListMdCell(item.categories.join(", "))} |`,
			);
		}
	}

	return lines.join("\n");
}

export const packagesCommand = defineCommand({
	meta: {
		name: "packages",
		description: "Summarize registry package specs, scopes, runtimes, and shared packages",
	},
	args: {
		source: {
			type: "string",
			description: "Comma-separated package sources to include (e.g., npm,pypi,docker)",
		},
		category: {
			type: "string",
			description: "Comma-separated categories to include",
		},
		exclude: {
			type: "string",
			description: "Comma-separated server names to exclude",
		},
		verified: {
			type: "boolean",
			description: "Only include verified servers",
		},
		"no-env": {
			type: "boolean",
			description: "Only include zero-secret servers",
		},
		"scoped-only": {
			type: "boolean",
			description: "Only include @scope/name packages",
		},
		"duplicates-only": {
			type: "boolean",
			description: "Only include packages referenced by multiple servers",
		},
		kind: {
			type: "string",
			description: "Filter package naming: all, scoped, or unscoped",
		},
		sort: {
			type: "string",
			description: "Sort packages by count, name, source, or verified",
		},
		order: {
			type: "string",
			description: "Sort order: asc or desc",
		},
		top: {
			type: "string",
			description: "Maximum number of packages to display",
		},
		limit: {
			type: "string",
			description: "Alias for --top",
		},
		format: {
			type: "string",
			description: "Output format: table, json, or markdown",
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
			description: "Output summary totals without package rows",
		},
		output: {
			type: "string",
			alias: "o",
			description: "Write output report to file path",
		},
	},
	async run({ args }) {
		if (args.json && args.markdown) {
			logger.error("Choose either --json or --markdown (not both at the same time).");
			process.exit(1);
		}

		const formatRaw = args.format?.trim().toLowerCase();
		if (
			formatRaw !== undefined &&
			formatRaw !== "" &&
			formatRaw !== "table" &&
			formatRaw !== "json" &&
			formatRaw !== "markdown"
		) {
			logger.error(`Invalid --format value: ${args.format}. Expected table, json, or markdown.`);
			process.exit(1);
		}

		let kind: PackageKindFilter;
		let sortField: PackageSortField;
		let order: CategoryOrder | undefined;
		let top: number | undefined;

		try {
			kind = parsePackageKind(args.kind);
			sortField = parsePackageSort(args.sort);
			order = parseCategoryOrder(args.order);
			top = parsePositiveLimit(args.top ?? args.limit);
		} catch (err) {
			logger.error(err instanceof Error ? err.message : String(err));
			process.exit(1);
		}

		const report = buildPackagesReport(listAllServers(), {
			source: args.source,
			category: args.category,
			exclude: args.exclude,
			verifiedOnly: Boolean(args.verified),
			noEnvOnly: isNoEnvFlag(args),
			scopedOnly: Boolean(args["scoped-only"]),
			duplicatesOnly: Boolean(args["duplicates-only"]),
			kind,
			sort: sortField,
			order,
			top,
		});

		const outputMode = args.json ? "json" : args.markdown ? "markdown" : formatRaw || "table";

		if (outputMode === "markdown") {
			const md = formatPackagesMarkdown(report, {
				summaryOnly: Boolean(args["summary-only"]),
			});
			if (args.output) {
				const written = writeListOutputFile(args.output, `${md}\n`);
				logger.success(`Wrote package report to ${written}`);
			} else {
				console.log(md);
			}
			return;
		}

		if (outputMode === "json") {
			const payload: Record<string, unknown> = {
				kind: args["scoped-only"] ? "scoped" : kind,
				audit: report.audit,
				scopes: report.scopes,
				runtimes: report.runtimes,
			};
			if (!args["summary-only"]) {
				payload.packages = report.packages;
			}
			const serialized = JSON.stringify(payload, null, 2);
			if (args.output) {
				const written = writeListOutputFile(args.output, `${serialized}\n`);
				logger.success(`Wrote package report to ${written}`);
			} else {
				console.log(serialized);
			}
			return;
		}

		if (args["summary-only"]) {
			logger.bold(
				`Registry Packages (${report.audit.totalServers} servers, ${report.audit.uniquePackages} unique)`,
			);
			console.log(
				`Scopes: ${report.audit.scopedPackages} scoped | ${report.audit.unscopedPackages} unscoped | ${report.audit.duplicatePackages} shared`,
			);
			return;
		}

		if (report.packages.length === 0) {
			logger.info("No packages matched your filters.");
			return;
		}

		console.log(pc.bold(formatPackagesTable(report).split("\n")[0]));
		for (const line of formatPackagesTable(report).split("\n").slice(1)) {
			console.log(line);
		}
	},
});
