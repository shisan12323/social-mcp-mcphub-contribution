import path from "node:path";
import { getClientByType, getValidClientTypes } from "../clients/client-detector.js";
import type { ClientType, ServerEntry } from "../clients/types.js";
import { findServer } from "./registry-loader.js";

export type AuditSeverity = "high" | "medium" | "low";

export type AuditFindingCode =
	| "plaintext-secret-env"
	| "plaintext-secret-arg"
	| "insecure-remote-http"
	| "broad-filesystem-root"
	| "unpinned-npx-package"
	| "unverified-registry-entry";

export interface AuditFinding {
	code: AuditFindingCode;
	severity: AuditSeverity;
	message: string;
	remediation: string;
}

export interface AuditedServerResult {
	name: string;
	transport: "stdio" | "remote" | "invalid";
	verifiedInRegistry: boolean;
	registryCategory?: string;
	score: number;
	highestSeverity: AuditSeverity | "none";
	findings: AuditFinding[];
}

export interface ClientAuditSummary {
	client: ClientType;
	displayName: string;
	detected: boolean;
	servers: AuditedServerResult[];
}

export interface AuditReport {
	checkedClients: number;
	detectedClients: number;
	totalServers: number;
	verifiedServers: number;
	passedServers: number;
	securityScore: number;
	counts: {
		high: number;
		medium: number;
		low: number;
	};
	clients: ClientAuditSummary[];
}

export const AUDIT_SEVERITY_RANK: Record<AuditSeverity, number> = {
	high: 3,
	medium: 2,
	low: 1,
};

const HARDCODED_SECRET_PREFIXES = [
	"sk-ant-",
	"sk-proj-",
	"sk-",
	"ghp_",
	"github_pat_",
	"glpat-",
	"xoxb-",
	"xoxp-",
	"AKIA",
	"AIza",
	"Bearer ",
];

const PLACEHOLDER_VALUE_RE = /^(<[^>]+>|YOUR_[A-Z0-9_]+|changeme|placeholder|xxx+|\.\.\.)$/i;
const SENSITIVE_ENV_KEY_RE = /(api[_-]?key|token|secret|password|passwd|private[_-]?key)/i;
const ARG_SECRET_FLAG_RE = /^--(?:api[-_]?key|token|secret|password|auth)=(.+)$/i;
const BROAD_ROOT_ARGS = new Set(["/", "\\", "C:\\", "C:/", "D:\\", "D:/"]);

function isEnvVarReference(value: string): boolean {
	return /^\$\{[A-Za-z0-9_.-]+\}$/.test(value) || /^\$[A-Za-z_][A-Za-z0-9_]*$/.test(value);
}

/**
 * Returns true if a string looks like a hardcoded credential prefix rather than a variable reference.
 */
export function looksLikeHardcodedSecret(value: string): boolean {
	const trimmed = value.trim();
	if (trimmed.length < 16 || isEnvVarReference(trimmed)) return false;
	return HARDCODED_SECRET_PREFIXES.some((prefix) => trimmed.startsWith(prefix));
}

/**
 * Validates and normalizes an audit severity filter value (`high`, `medium`, or `low`).
 */
export function parseAuditSeverity(raw?: string): AuditSeverity | undefined {
	if (!raw || raw.trim() === "") return undefined;
	const normalized = raw.trim().toLowerCase();
	if (normalized === "high" || normalized === "medium" || normalized === "low") {
		return normalized;
	}
	throw new Error(`Invalid severity "${raw}". Valid options: high, medium, low.`);
}

/**
 * Returns true when an HTTP URL uses cleartext `http://` against a non-loopback host.
 */
export function isInsecureRemoteHttp(rawUrl: string): boolean {
	if (!/^http:\/\//i.test(rawUrl.trim())) return false;
	try {
		const parsed = new URL(rawUrl.trim());
		const host = parsed.hostname.toLowerCase();
		return host !== "localhost" && host !== "127.0.0.1" && host !== "::1" && host !== "[::1]";
	} catch {
		return true;
	}
}

function hasPinnedNpmVersion(spec: string): boolean {
	const trimmed = spec.trim();
	if (!trimmed) return true;
	const atIndex = trimmed.lastIndexOf("@");
	return atIndex > 0 && atIndex < trimmed.length - 1;
}

/**
 * Extracts an unpinned package specifier from `npx`, `bunx`, `pnpx`, or `pnpm dlx` invocations.
 */
export function extractUnpinnedPackage(command: string, args: string[] = []): string | null {
	const base = path.basename(command.trim()).toLowerCase();
	const isPackageRunner = base === "npx" || base === "bunx" || base === "pnpx";
	const isPnpmDlx = base === "pnpm" && args[0] === "dlx";
	if (!isPackageRunner && !isPnpmDlx) return null;

	const startIndex = isPnpmDlx ? 1 : 0;
	let expectFlagValue = false;
	for (let i = startIndex; i < args.length; i++) {
		const token = (args[i] ?? "").trim();
		if (!token) continue;
		if (expectFlagValue) {
			expectFlagValue = false;
			if (!hasPinnedNpmVersion(token)) return token;
			return null;
		}
		if (token === "-p" || token === "--package") {
			expectFlagValue = true;
			continue;
		}
		if (token.startsWith("-")) continue;
		return hasPinnedNpmVersion(token) ? null : token;
	}
	return null;
}

/**
 * Audits a single AI client's MCP server definition for security and supply-chain issues.
 */
export function auditServerEntry(name: string, entry: ServerEntry): AuditedServerResult {
	const findings: AuditFinding[] = [];
	const transport: AuditedServerResult["transport"] = entry.url
		? "remote"
		: entry.command
			? "stdio"
			: "invalid";

	if (entry.env) {
		for (const [key, rawVal] of Object.entries(entry.env)) {
			const val = rawVal.trim();
			if (!val || isEnvVarReference(val) || PLACEHOLDER_VALUE_RE.test(val)) continue;
			const hasPrefix = looksLikeHardcodedSecret(val);
			const secretKeyLiteral = SENSITIVE_ENV_KEY_RE.test(key) && val.length >= 16;
			if (hasPrefix || secretKeyLiteral) {
				findings.push({
					code: "plaintext-secret-env",
					severity: "high",
					message: `Plaintext credential detected in env.${key}`,
					remediation: `Replace literal value in env.${key} with \${${key}} or run clawleak clean`,
				});
			}
		}
	}

	const args = Array.isArray(entry.args) ? entry.args : [];
	for (const arg of args) {
		const flagMatch = ARG_SECRET_FLAG_RE.exec(arg);
		const candidate = flagMatch ? (flagMatch[1] ?? "").trim() : arg.trim();
		if (
			looksLikeHardcodedSecret(candidate) ||
			(flagMatch &&
				candidate.length >= 12 &&
				!isEnvVarReference(candidate) &&
				!PLACEHOLDER_VALUE_RE.test(candidate))
		) {
			findings.push({
				code: "plaintext-secret-arg",
				severity: "high",
				message: "Plaintext credential detected in server CLI args",
				remediation: "Pass credentials through env variable references instead of literal CLI args",
			});
			break;
		}
	}

	if (entry.url && isInsecureRemoteHttp(entry.url)) {
		findings.push({
			code: "insecure-remote-http",
			severity: "high",
			message: `Remote server uses unencrypted HTTP endpoint "${entry.url}"`,
			remediation: "Switch remote MCP endpoint URL to https://",
		});
	}

	const broadRoot = args.find((arg) => BROAD_ROOT_ARGS.has(arg.trim()));
	if (broadRoot) {
		findings.push({
			code: "broad-filesystem-root",
			severity: "medium",
			message: `Server exposes broad filesystem root "${broadRoot}"`,
			remediation: "Restrict filesystem/git scope to the current project directory instead of root",
		});
	}

	if (entry.command) {
		const unpinned = extractUnpinnedPackage(entry.command, args);
		if (unpinned) {
			findings.push({
				code: "unpinned-npx-package",
				severity: "medium",
				message: `Package "${unpinned}" runs without a pinned @version`,
				remediation: `Pin an explicit version (for example "${unpinned}@<version>") to prevent mutable supply-chain drift`,
			});
		}
	}

	let regServer: ReturnType<typeof findServer>;
	try {
		regServer = findServer(name);
	} catch {
		regServer = undefined;
	}
	const verifiedInRegistry = Boolean(regServer?.verified);
	if (!regServer) {
		findings.push({
			code: "unverified-registry-entry",
			severity: "low",
			message: `Server "${name}" is not present in the curated mcphub registry`,
			remediation: "Review package provenance carefully or verify via `mcphub search`",
		});
	}

	return {
		name,
		transport,
		verifiedInRegistry,
		...(regServer ? { registryCategory: regServer.category } : {}),
		score: computeServerSecurityScore(findings),
		highestSeverity: getHighestSeverity(findings),
		findings,
	};
}

function computeServerSecurityScore(findings: AuditFinding[]): number {
	let penalty = 0;
	for (const f of findings) {
		if (f.severity === "high") penalty += 35;
		else if (f.severity === "medium") penalty += 15;
		else penalty += 5;
	}
	return Math.max(0, 100 - penalty);
}

function getHighestSeverity(findings: AuditFinding[]): AuditedServerResult["highestSeverity"] {
	if (findings.some((f) => f.severity === "high")) return "high";
	if (findings.some((f) => f.severity === "medium")) return "medium";
	if (findings.some((f) => f.severity === "low")) return "low";
	return "none";
}

/**
 * Audits AI client configurations and optionally filters by client, server, severity, or findings presence.
 */
export function runSecurityAudit(
	opts: {
		clients?: ClientType[];
		servers?: string[];
		excludeServers?: string[];
		detectedOnly?: boolean;
		minSeverity?: AuditSeverity;
		onlyFindings?: boolean;
	} = {},
): AuditReport {
	const types = opts.clients && opts.clients.length > 0 ? opts.clients : getValidClientTypes();
	const allowSet =
		opts.servers && opts.servers.length > 0
			? new Set(opts.servers.map((s) => s.trim()).filter(Boolean))
			: null;
	const excludeSet =
		opts.excludeServers && opts.excludeServers.length > 0
			? new Set(opts.excludeServers.map((s) => s.trim()).filter(Boolean))
			: null;
	const minRank = opts.minSeverity ? AUDIT_SEVERITY_RANK[opts.minSeverity] : 1;

	const clients: ClientAuditSummary[] = [];
	const counts = { high: 0, medium: 0, low: 0 };
	let totalServers = 0;
	let verifiedServers = 0;
	let passedServers = 0;
	let scoreSum = 0;

	for (const clientType of types) {
		const handler = getClientByType(clientType);
		const detected = handler.isInstalled();
		if (opts.detectedOnly && !detected) continue;

		const rawServers = detected ? handler.listServers() : {};
		const auditedServers: AuditedServerResult[] = [];

		for (const serverName of Object.keys(rawServers).sort()) {
			if (allowSet && !allowSet.has(serverName)) continue;
			if (excludeSet?.has(serverName)) continue;

			const baseResult = auditServerEntry(serverName, rawServers[serverName] ?? {});
			const visibleFindings = baseResult.findings.filter(
				(f) => AUDIT_SEVERITY_RANK[f.severity] >= minRank,
			);
			if (opts.onlyFindings && visibleFindings.length === 0) continue;

			const serverResult: AuditedServerResult = {
				...baseResult,
				findings: visibleFindings,
				highestSeverity: getHighestSeverity(visibleFindings),
				score: computeServerSecurityScore(visibleFindings),
			};

			totalServers += 1;
			if (serverResult.verifiedInRegistry) verifiedServers += 1;
			if (visibleFindings.length === 0) passedServers += 1;
			scoreSum += serverResult.score;
			for (const finding of visibleFindings) {
				counts[finding.severity] += 1;
			}
			auditedServers.push(serverResult);
		}

		if ((allowSet || excludeSet || opts.onlyFindings) && auditedServers.length === 0) {
			continue;
		}

		clients.push({
			client: handler.type,
			displayName: handler.displayName,
			detected,
			servers: auditedServers,
		});
	}

	return {
		checkedClients: clients.length,
		detectedClients: clients.filter((c) => c.detected).length,
		totalServers,
		verifiedServers,
		passedServers,
		securityScore: totalServers === 0 ? 100 : Math.round(scoreSum / totalServers),
		counts,
		clients,
	};
}

/**
 * Returns true if any reported audit finding meets or exceeds `--fail-on`.
 */
export function shouldFailAudit(report: AuditReport, threshold?: AuditSeverity): boolean {
	if (!threshold) return false;
	if (threshold === "high") return report.counts.high > 0;
	if (threshold === "medium") return report.counts.high > 0 || report.counts.medium > 0;
	return report.counts.high > 0 || report.counts.medium > 0 || report.counts.low > 0;
}

const AUDIT_SARIF_LEVEL: Record<AuditSeverity, "error" | "warning" | "note"> = {
	high: "error",
	medium: "warning",
	low: "note",
};

const AUDIT_SARIF_RULES: Array<{
	id: AuditFindingCode;
	name: string;
	shortDescription: string;
	defaultLevel: "error" | "warning" | "note";
}> = [
	{
		id: "plaintext-secret-env",
		name: "Plaintext Secret in Environment Variable",
		shortDescription: "Hardcoded token or credential detected in MCP server env config",
		defaultLevel: "error",
	},
	{
		id: "plaintext-secret-arg",
		name: "Plaintext Secret in CLI Argument",
		shortDescription: "Hardcoded credential passed via MCP server command arguments",
		defaultLevel: "error",
	},
	{
		id: "insecure-remote-http",
		name: "Insecure Cleartext HTTP Remote MCP URL",
		shortDescription: "Non-loopback remote MCP endpoint configured over cleartext http://",
		defaultLevel: "error",
	},
	{
		id: "broad-filesystem-root",
		name: "Overly Broad Filesystem Root Access",
		shortDescription: "MCP server granted access to filesystem root directory",
		defaultLevel: "warning",
	},
	{
		id: "unpinned-npx-package",
		name: "Unpinned npx Package Version",
		shortDescription: "MCP server launches npx package without an explicit @version pin",
		defaultLevel: "warning",
	},
	{
		id: "unverified-registry-entry",
		name: "Unverified Custom MCP Server Entry",
		shortDescription: "Configured MCP server does not match a verified mcphub catalog entry",
		defaultLevel: "note",
	},
];

/**
 * Formats a security AuditReport as SARIF 2.1.0 JSON for GitHub Code Scanning.
 */
export function formatAuditSarif(report: AuditReport, version = "0.70.0"): Record<string, unknown> {
	const results: Array<Record<string, unknown>> = [];

	for (const clientSummary of report.clients) {
		for (const server of clientSummary.servers) {
			for (const finding of server.findings) {
				results.push({
					ruleId: finding.code,
					level: AUDIT_SARIF_LEVEL[finding.severity],
					message: {
						text: `[${clientSummary.client}/${server.name}] ${finding.message} Fix: ${finding.remediation}`,
					},
					locations: [
						{
							physicalLocation: {
								artifactLocation: {
									uri: `${clientSummary.client}/${server.name}`,
								},
							},
						},
					],
				});
			}
		}
	}

	return {
		$schema:
			"https://raw.githubusercontent.com/oasis-tcs/sarif-spec/master/Schemata/sarif-schema-2.1.0.json",
		version: "2.1.0",
		runs: [
			{
				tool: {
					driver: {
						name: "mcphub",
						version,
						informationUri: "https://github.com/tranhoangtu-it/mcphub",
						rules: AUDIT_SARIF_RULES.map((rule) => ({
							id: rule.id,
							name: rule.name,
							shortDescription: { text: rule.shortDescription },
							defaultConfiguration: { level: rule.defaultLevel },
						})),
					},
				},
				results,
			},
		],
	};
}
