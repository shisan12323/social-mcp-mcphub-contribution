import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getClientByType, getValidClientTypes } from "../src/clients/client-detector.js";
import {
	auditCommand,
	formatAuditMarkdown,
	summarizeAuditReport,
} from "../src/commands/audit-command.js";
import {
	authorsCommand,
	filterAndSortAuthors,
	formatAuthorsMarkdown,
	parseAuthorSort,
	summarizeAuthors,
} from "../src/commands/authors-command.js";
import {
	buildBundleEnvTemplate,
	buildBundleMcpSnippet,
	bundleCommand,
	collectBundleEnvSummary,
	exportBundleConfig,
	filterBundles,
	formatBundleInstallMarkdown,
	formatBundleListMarkdown,
	parseBundleSort,
	summarizeBundleInstall,
	writeBundleReportOutput,
} from "../src/commands/bundle-command.js";
import {
	categoriesCommand,
	filterAndSortCategories,
	formatCategoriesMarkdown,
	parseCategoryOrder,
	parseCategorySort,
	parseMinCount,
	summarizeCategories,
} from "../src/commands/categories-command.js";
import {
	clientsCommand,
	filterAndSortClients,
	formatClientsMarkdown,
	parseClientSort,
	summarizeSupportedClients,
} from "../src/commands/clients-command.js";
import {
	buildCoverageReport,
	coverageCommand,
	formatCoverageMarkdown,
	formatCoverageTable,
	parseCoverageSort,
} from "../src/commands/coverage-command.js";
import { diffCommand, formatDiffMarkdown } from "../src/commands/diff-command.js";
import {
	type DoctorReport,
	filterDoctorReport,
	formatDoctorMarkdown,
	parseDoctorTransport,
	runDoctor,
	shouldFailDoctor,
	validateFailOn,
} from "../src/commands/doctor-command.js";
import {
	envVarsCommand,
	filterAndSortEnvVars,
	formatEnvVarsMarkdown,
	parseEnvVarSort,
	summarizeEnvVars,
} from "../src/commands/env-vars-command.js";
import {
	exportCommand,
	formatExportMarkdown,
	isEmptyExport,
	parseExportServerList,
	summarizeExportSnapshot,
} from "../src/commands/export-command.js";
import {
	buildHealthReport,
	evaluateServerHealth,
	formatHealthMarkdown,
	formatHealthTable,
	healthCommand,
	parseHealthSort,
	parseHealthStatus,
	parseScoreThreshold,
} from "../src/commands/health-command.js";
import {
	filterImportSnapshot,
	formatImportMarkdown,
	hasImportedChanges,
	importCommand,
	summarizeImportReport,
	writeImportOutputFile,
} from "../src/commands/import-command.js";
import {
	buildEnvTemplate,
	buildMcpServerSnippet,
	formatServerInfoMarkdown,
	infoCommand,
	summarizeServerInfo,
} from "../src/commands/info-command.js";
import {
	applyServerEnv,
	formatInstallMarkdown,
	installCommand,
	parseClientFilter,
	parseEnvOverrides,
	shouldDelegateToMcpman,
	summarizeInstallOutcome,
	writeInstallOutputFile,
} from "../src/commands/install-command.js";
import {
	auditServerLinkCoverage,
	extractUrlDomain,
	filterAndSortDomains,
	formatLinksMarkdown,
	linksCommand,
	parseLinkSort,
	parseLinkType,
	summarizeServerLinks,
} from "../src/commands/links-command.js";
import {
	filterServers,
	formatListMarkdown,
	isNoEnvFlag,
	listCommand,
	parseCsvFilter,
	parsePositiveLimit,
	parseServerSort,
	sortServers,
	summarizeServerList,
	writeListOutputFile,
} from "../src/commands/list-command.js";
import {
	buildPackagesReport,
	extractPackageScope,
	formatPackagesMarkdown,
	formatPackagesTable,
	packagesCommand,
	parsePackageKind,
	parsePackageSort,
	resolvePackageRuntime,
} from "../src/commands/packages-command.js";
import {
	formatSearchMarkdown,
	searchCommand,
	shouldFailEmptySearch,
} from "../src/commands/search-command.js";
import {
	filterAndSortSources,
	formatSourcesMarkdown,
	parseSourceSort,
	sourcesCommand,
	summarizeSources,
} from "../src/commands/sources-command.js";
import {
	computeHubStats,
	formatStatsMarkdown,
	statsCommand,
} from "../src/commands/stats-command.js";
import {
	formatStatusMarkdown,
	hasStatusFailure,
	inspectClientStatus,
	summarizeClientStatus,
} from "../src/commands/status-command.js";
import {
	formatSyncMarkdown,
	hasSyncDrift,
	summarizeSyncReport,
	syncCommand,
} from "../src/commands/sync-command.js";
import {
	filterAndSortTags,
	formatTagsMarkdown,
	parseTagSort,
	summarizeTags,
	tagsCommand,
} from "../src/commands/tags-command.js";
import {
	filterAndSortTransports,
	formatTransportsMarkdown,
	parseTransportSort,
	resolveServerTransport,
	summarizeTransports,
	transportsCommand,
} from "../src/commands/transports-command.js";
import {
	formatUninstallMarkdown,
	hasPlannedRemoval,
	hasRemovedTarget,
	summarizeUninstallOutcome,
	uninstallCommand,
	writeUninstallOutputFile,
} from "../src/commands/uninstall-command.js";
import type { ClientDiffReport } from "../src/core/client-differ.js";
import {
	applyOnlyChanged,
	diffClientConfigs,
	hasClientDiff,
	parseServerFilter,
	summarizeClientDiff,
} from "../src/core/client-differ.js";
import { type SyncReport, syncClientServers } from "../src/core/client-syncer.js";
import {
	exportClientConfigs,
	exportPortableMcpServers,
	importClientConfigs,
} from "../src/core/config-portability.js";
import {
	buildInstallPlan,
	findPlaceholderEnvVars,
	installDirect,
} from "../src/core/direct-installer.js";
import { buildUninstallPlan, uninstallDirect } from "../src/core/direct-uninstaller.js";
import {
	findBundle,
	findServer,
	listAllServers,
	resolveBundleServers,
	searchServers,
} from "../src/core/registry-loader.js";
import {
	auditServerEntry,
	extractUnpinnedPackage,
	formatAuditSarif,
	isInsecureRemoteHttp,
	parseAuditSeverity,
	runSecurityAudit,
	shouldFailAudit,
} from "../src/core/security-auditor.js";
import { APP_VERSION, REGISTRY_REMOTE_URL } from "../src/utils/constants.js";

test("supported client registry includes zed and gemini-cli", () => {
	const types = getValidClientTypes();
	for (const expected of [
		"claude-desktop",
		"cursor",
		"vscode",
		"windsurf",
		"claude-code",
		"zed",
		"gemini-cli",
		"roo-code",
		"opencode",
		"continue",
	] as const) {
		assert.ok(types.includes(expected), `missing client ${expected}`);
	}
});

test("client handlers read/write expected config paths and root keys", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-test-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");

	try {
		const gemini = getClientByType("gemini-cli");
		const zed = getClientByType("zed");

		const sampleEntry = { command: "npx", args: ["-y", "agent-qa", "mcp"] };
		gemini.addServer("agent-qa", sampleEntry);
		zed.addServer("agent-qa", sampleEntry);

		const geminiJson = JSON.parse(
			fs.readFileSync(path.join(tmpHome, ".gemini", "settings.json"), "utf-8"),
		);
		assert.deepEqual(geminiJson.mcpServers["agent-qa"], sampleEntry);

		const zedJson = JSON.parse(
			fs.readFileSync(path.join(tmpHome, ".config", "zed", "settings.json"), "utf-8"),
		);
		assert.deepEqual(zedJson.context_servers["agent-qa"], sampleEntry);

		assert.throws(() => gemini.addServer("__proto__", sampleEntry), /Invalid server name/);

		gemini.removeServer("agent-qa");
		assert.deepEqual(gemini.listServers(), {});
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevXdg !== undefined) process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("installDirect writes to targeted client and reports unknown client cleanly", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-direct-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;

	try {
		const okResults = installDirect(
			"deeplead",
			{ command: "npx", args: ["-y", "mcp-remote", "https://www.deeplead.io/api/mcp"] },
			"gemini-cli",
		);
		assert.equal(okResults.length, 1);
		assert.equal(okResults[0]?.success, true);

		const badResults = installDirect(
			"deeplead",
			{ command: "npx", args: ["-y", "mcp-remote"] },
			"nonexistent" as never,
		);
		assert.equal(badResults.length, 1);
		assert.equal(badResults[0]?.success, false);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("registry loader resolves newly contributed servers and bundles", () => {
	for (const name of ["agent-qa", "deeplead", "invokely-mcp-connector"]) {
		const entry = findServer(name);
		assert.ok(entry, `expected server ${name} in built registry index`);
	}

	const qaMatches = searchServers("testing");
	assert.ok(qaMatches.some((s) => s.name === "agent-qa"));

	const bundle = findBundle("web-developer");
	assert.ok(bundle, "expected web-developer bundle");
	const resolved = resolveBundleServers(bundle);
	assert.ok(resolved.length >= 5);
});

test("uninstallDirect removes installed server and reports missing server cleanly", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-uninstall-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;

	try {
		const entry = { command: "npx", args: ["-y", "agent-qa", "mcp"] };
		installDirect("agent-qa", entry, "zed");

		const removed = uninstallDirect("agent-qa", "zed");
		assert.equal(removed.length, 1);
		assert.equal(removed[0]?.removed, true);
		assert.deepEqual(getClientByType("zed").listServers(), {});

		const absent = uninstallDirect("agent-qa", "zed");
		assert.equal(absent.length, 1);
		assert.equal(absent[0]?.removed, false);

		const badClient = uninstallDirect("agent-qa", "nonexistent" as never);
		assert.equal(badClient.length, 1);
		assert.equal(badClient[0]?.removed, false);
		assert.ok(badClient[0]?.error);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("inspectClientStatus reports detected clients and configured server names", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-status-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData");
	Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");

	try {
		installDirect("deeplead", { command: "npx", args: ["-y", "deeplead"] }, "gemini-cli");
		const single = inspectClientStatus("gemini-cli");
		assert.equal(single.length, 1);
		assert.equal(single[0]?.detected, true);
		assert.deepEqual(single[0]?.servers, ["deeplead"]);

		const all = inspectClientStatus();
		assert.equal(all.length, getValidClientTypes().length);
		const cursorEntry = all.find((c) => c.client === "cursor");
		assert.equal(cursorEntry?.detected, false);
		assert.deepEqual(cursorEntry?.servers, []);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevXdg !== undefined) process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("constants expose updated version and tranhoangtu-it remote registry URL", () => {
	assert.equal(APP_VERSION, "0.71.0");
	assert.equal(
		REGISTRY_REMOTE_URL,
		"https://raw.githubusercontent.com/tranhoangtu-it/mcphub/main/registry/index.json",
	);
});

test("RooCodeClient and OpenCodeClient read/write expected config formats", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-wave3-clients-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData");
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	try {
		const roo = getClientByType("roo-code");
		const opencode = getClientByType("opencode");
		const entry = { command: "npx", args: ["-y", "agent-qa"], env: { API_KEY: "real-secret" } };

		roo.addServer("agent-qa", entry);
		opencode.addServer("agent-qa", entry);
		opencode.addServer("remote-srv", { type: "http", url: "https://mcp.example.com/sse" });

		assert.deepEqual(roo.listServers()["agent-qa"], entry);
		assert.deepEqual(opencode.listServers()["agent-qa"], entry);
		assert.deepEqual(opencode.listServers()["remote-srv"], {
			type: "http",
			url: "https://mcp.example.com/sse",
		});

		const openRaw = JSON.parse(
			fs.readFileSync(path.join(tmpHome, ".config", "opencode", "opencode.json"), "utf-8"),
		);
		assert.equal(openRaw.mcp["agent-qa"].type, "local");
		assert.deepEqual(openRaw.mcp["agent-qa"].command, ["npx", "-y", "agent-qa"]);
		assert.equal(openRaw.mcp["remote-srv"].type, "remote");

		assert.throws(() => opencode.addServer("__proto__", entry), /Invalid server name/);
		opencode.removeServer("remote-srv");
		assert.equal(opencode.listServers()["remote-srv"], undefined);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("runDoctor detects healthy executables, missing binaries, bad URLs, and placeholder env vars", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-doctor-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;

	try {
		const gemini = getClientByType("gemini-cli");
		gemini.addServer("ok-node", { command: process.execPath, args: ["--version"] });
		gemini.addServer("missing-bin", {
			command: "definitely-not-on-path-xyz-123",
			env: { TOKEN: "<YOUR_TOKEN>" },
		});
		gemini.addServer("bad-url", { type: "http", url: "ftp://invalid.local" });

		const report = runDoctor("gemini-cli");
		assert.equal(report.checkedClients, 1);
		assert.equal(report.detectedClients, 1);
		assert.equal(report.totalServers, 3);
		assert.equal(report.healthy, 1);
		assert.equal(report.warnings, 1);
		assert.equal(report.errors, 1);

		const byName = new Map(report.clients[0]?.servers.map((s) => [s.name, s]));
		assert.equal(byName.get("ok-node")?.status, "healthy");
		assert.equal(byName.get("missing-bin")?.status, "warning");
		assert.equal(byName.get("missing-bin")?.issues.length, 2);
		assert.equal(byName.get("bad-url")?.status, "error");
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("syncClientServers copies servers across clients with dry-run and overwrite control", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-sync-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData");
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	try {
		const source = getClientByType("gemini-cli");
		const target = getClientByType("opencode");

		source.addServer("agent-qa", { command: "npx", args: ["-y", "agent-qa"] });
		source.addServer("deeplead", { command: "npx", args: ["-y", "deeplead"] });
		target.addServer("deeplead", { command: "node", args: ["custom-deeplead.js"] });

		assert.throws(
			() => syncClientServers({ from: "gemini-cli", to: "gemini-cli" }),
			/cannot be the same/,
		);

		const preview = syncClientServers({ from: "gemini-cli", dryRun: true });
		assert.equal(preview.sourceServerCount, 2);
		assert.equal(preview.targets.length, 1);
		assert.deepEqual(preview.targets[0]?.synced, ["agent-qa"]);
		assert.deepEqual(preview.targets[0]?.skipped, ["deeplead"]);
		assert.equal(target.listServers()["agent-qa"], undefined);

		const applied = syncClientServers({ from: "gemini-cli", to: "opencode" });
		assert.deepEqual(applied.targets[0]?.synced, ["agent-qa"]);
		assert.deepEqual(applied.targets[0]?.skipped, ["deeplead"]);
		assert.deepEqual(target.listServers().deeplead?.command, "node");
		assert.deepEqual(target.listServers()["agent-qa"]?.command, "npx");

		const overwritten = syncClientServers({
			from: "gemini-cli",
			to: "opencode",
			overwrite: true,
		});
		assert.deepEqual(overwritten.targets[0]?.synced, ["agent-qa", "deeplead"]);
		assert.deepEqual(overwritten.targets[0]?.skipped, []);
		assert.deepEqual(target.listServers().deeplead?.command, "npx");
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("ContinueClient and config export/import preserve existing servers unless overwrite is set", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-portability-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;

	try {
		const cont = getClientByType("continue");
		cont.addServer("postgres", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-postgres"],
		});

		const rawContinue = JSON.parse(
			fs.readFileSync(path.join(tmpHome, ".continue", "config.json"), "utf-8"),
		);
		assert.equal(rawContinue.mcpServers.postgres.command, "npx");

		const snapshot = exportClientConfigs("continue");
		assert.equal(snapshot.schemaVersion, 1);
		assert.equal(snapshot.serverCount, 1);
		assert.equal(snapshot.clients.continue?.postgres?.command, "npx");

		const gemini = getClientByType("gemini-cli");
		gemini.addServer("postgres", { command: "node", args: ["local-pg.js"] });

		const dry = importClientConfigs(
			{
				schemaVersion: 1,
				exportedAt: snapshot.exportedAt,
				clients: {
					"gemini-cli": {
						postgres: { command: "npx", args: ["-y", "pg"] },
						github: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"] },
					},
				},
			},
			{ dryRun: true },
		);
		assert.equal(dry.totalImported, 1);
		assert.equal(dry.totalSkipped, 1);
		assert.equal(gemini.listServers().github, undefined);

		const applied = importClientConfigs(
			{
				schemaVersion: 1,
				exportedAt: snapshot.exportedAt,
				clients: {
					"gemini-cli": {
						postgres: { command: "npx", args: ["-y", "pg"] },
						github: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"] },
					},
				},
			},
			{ overwrite: true },
		);
		assert.equal(applied.totalImported, 2);
		assert.equal(applied.totalSkipped, 0);
		assert.equal(gemini.listServers().postgres?.command, "npx");
		assert.equal(gemini.listServers().github?.command, "npx");

		assert.throws(
			() =>
				importClientConfigs(
					JSON.parse(
						'{"schemaVersion":1,"clients":{"gemini-cli":{"__proto__":{"command":"bad"}}}}',
					),
				),
			/invalid server name/,
		);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("diffClientConfigs identifies onlyLeft, onlyRight, changed fields, and identical servers", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-diff-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;

	try {
		const cursor = getClientByType("cursor");
		const vscode = getClientByType("vscode");

		cursor.addServer("same", { command: "npx", args: ["-y", "pkg-same"] });
		vscode.addServer("same", { command: "npx", args: ["-y", "pkg-same"] });

		cursor.addServer("only-cursor", { command: "uvx", args: ["mcp-a"] });
		vscode.addServer("only-vscode", { url: "https://example.com/mcp", type: "http" });

		cursor.addServer("drifted", {
			command: "npx",
			args: ["-y", "pkg-v1"],
			env: { API_TOKEN: "secret-a" },
		});
		vscode.addServer("drifted", {
			command: "npx",
			args: ["-y", "pkg-v2"],
			env: { API_TOKEN: "secret-b" },
		});

		const report = diffClientConfigs("cursor", "vscode");
		assert.deepEqual(report.onlyLeft, ["only-cursor"]);
		assert.deepEqual(report.onlyRight, ["only-vscode"]);
		assert.deepEqual(report.identical, ["same"]);
		assert.equal(report.changed.length, 1);
		assert.equal(report.changed[0]?.name, "drifted");
		assert.deepEqual(report.changed[0]?.fields, ["args", "env"]);
		assert.equal(JSON.stringify(report).includes("secret-a"), false);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("filterServers and doctor --fail-on threshold helpers filter and enforce policies cleanly", () => {
	const sample = [
		{
			name: "alpha",
			package: "@org/alpha",
			source: "npm",
			description: "Alpha search server",
			category: "web",
			tags: ["search", "Web"],
			author: "test",
			verified: true,
			config: { command: "npx", args: ["-y", "@org/alpha"] },
		},
		{
			name: "beta",
			package: "mcp-beta",
			source: "pypi",
			description: "Beta local runner",
			category: "developer-tools",
			tags: ["local"],
			author: "test",
			verified: false,
			config: { command: "uvx", args: ["mcp-beta"] },
		},
	];

	assert.deepEqual(
		filterServers(sample, { tag: "SEARCH", source: "npm", verified: true }).map((s) => s.name),
		["alpha"],
	);
	assert.deepEqual(
		filterServers(sample, { source: "pypi" }).map((s) => s.name),
		["beta"],
	);

	assert.equal(validateFailOn("WARNING"), "warning");
	assert.throws(() => validateFailOn("critical"), /Invalid --fail-on/);
	assert.equal(
		shouldFailDoctor(
			{
				checkedClients: 1,
				detectedClients: 1,
				totalServers: 1,
				healthy: 0,
				warnings: 1,
				errors: 0,
				clients: [],
			},
			"error",
		),
		false,
	);
	assert.equal(
		shouldFailDoctor(
			{
				checkedClients: 1,
				detectedClients: 1,
				totalServers: 1,
				healthy: 0,
				warnings: 1,
				errors: 0,
				clients: [],
			},
			"warning",
		),
		true,
	);
});

test("buildInstallPlan and buildUninstallPlan preview changes without writing files", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-dryrun-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;

	try {
		const geminiCfg = path.join(tmpHome, ".gemini", "settings.json");
		const entry = {
			command: "npx",
			args: ["-y", "agent-qa"],
			env: { API_TOKEN: "<YOUR_API_TOKEN>", MODE: "strict" },
		};

		const createPlan = buildInstallPlan("agent-qa", entry, "gemini-cli");
		assert.equal(createPlan.serverName, "agent-qa");
		assert.equal(createPlan.targetClients.length, 1);
		assert.equal(createPlan.targetClients[0]?.action, "create");
		assert.equal(createPlan.targetClients[0]?.detected, false);
		assert.deepEqual(createPlan.placeholderEnvVars, ["API_TOKEN"]);
		assert.equal(fs.existsSync(geminiCfg), false);

		assert.deepEqual(findPlaceholderEnvVars({ command: "node", env: { EMPTY: "" } }), ["EMPTY"]);

		// Now write an initial config and verify overwrite + uninstall dry-run leave disk untouched
		const gemini = getClientByType("gemini-cli");
		gemini.addServer("agent-qa", { command: "npx", args: ["-y", "old-agent-qa"] });
		const beforeContent = fs.readFileSync(geminiCfg, "utf-8");

		const overwritePlan = buildInstallPlan("agent-qa", entry, "gemini-cli");
		assert.equal(overwritePlan.targetClients[0]?.action, "overwrite");
		assert.deepEqual(overwritePlan.targetClients[0]?.existingEntry, {
			command: "npx",
			args: ["-y", "old-agent-qa"],
		});
		assert.equal(fs.readFileSync(geminiCfg, "utf-8"), beforeContent);

		const uninstallPlan = buildUninstallPlan("agent-qa", "gemini-cli");
		assert.equal(uninstallPlan.length, 1);
		assert.equal(uninstallPlan[0]?.action, "remove");
		assert.equal(fs.readFileSync(geminiCfg, "utf-8"), beforeContent);

		const missingPlan = buildUninstallPlan("never-installed", "gemini-cli");
		assert.equal(missingPlan[0]?.action, "not_configured");
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("summarizeCategories aggregates category counts and supports combined search filtering", () => {
	const sample = [
		{
			name: "z-srv",
			package: "@org/z",
			source: "npm",
			description: "Z",
			category: "web",
			tags: ["search"],
			author: "t",
			verified: true,
			config: { command: "npx", args: ["-y", "@org/z"] },
		},
		{
			name: "a-srv",
			package: "@org/a",
			source: "npm",
			description: "A",
			category: "web",
			tags: ["scrape"],
			author: "t",
			verified: false,
			config: { command: "npx", args: ["-y", "@org/a"] },
		},
		{
			name: "d-srv",
			package: "@org/d",
			source: "pypi",
			description: "D",
			category: "database",
			tags: ["sql"],
			author: "t",
			verified: true,
			config: { command: "uvx", args: ["@org/d"] },
		},
	];

	const summary = summarizeCategories(sample);
	assert.equal(summary.length, 2);
	assert.deepEqual(summary[0], {
		category: "database",
		total: 1,
		verified: 1,
		servers: ["d-srv"],
	});
	assert.deepEqual(summary[1], {
		category: "web",
		total: 2,
		verified: 1,
		servers: ["a-srv", "z-srv"],
	});

	const searchFiltered = filterServers(searchServers("search"), { verified: true });
	assert.ok(searchFiltered.length > 0);
	assert.ok(searchFiltered.every((s) => s.verified));
});

test("runDoctor supports targetServer filtering and populates remediation hints", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-doctor-filter-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;

	try {
		const gemini = getClientByType("gemini-cli");
		gemini.addServer("healthy-node", { command: process.execPath, args: ["--version"] });
		gemini.addServer("broken-remote", {
			type: "http",
			url: "ftp://invalid.local",
			env: { API_KEY: "YOUR_API_KEY" },
		});

		const filtered = runDoctor("gemini-cli", "broken-remote");
		assert.equal(filtered.totalServers, 1);
		assert.equal(filtered.errors, 1);
		assert.equal(filtered.healthy, 0);
		const diag = filtered.clients[0]?.servers[0];
		assert.equal(diag?.name, "broken-remote");
		assert.equal(diag?.fixes.length, 2);
		assert.ok(diag?.fixes.some((f) => f.includes("http:// or https://")));
		assert.ok(diag?.fixes.some((f) => f.includes("API_KEY")));
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("exportBundleConfig resolves portable mcpServers map and applies exclude filter", () => {
	const exported = exportBundleConfig("devops", ["sentry"]);
	assert.ok(exported);
	assert.equal(exported.bundle, "devops");
	assert.equal(exported.mcpServers.sentry, undefined);
	assert.ok(exported.mcpServers.docker);
	assert.equal(exportBundleConfig("nonexistent-bundle-xyz"), null);
});

test("importClientConfigs supports flat mcpServers format across detected or targeted clients", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-mcpservers-import-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData");
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	try {
		const gemini = getClientByType("gemini-cli");
		gemini.addServer("existing", { command: "npx", args: ["-y", "existing"] });

		const payload = {
			mcpServers: {
				existing: { command: "npx", args: ["-y", "new-existing"] },
				fetch: { command: "uvx", args: ["mcp-server-fetch"] },
			},
		};

		const dry = importClientConfigs(payload, { client: "gemini-cli", dryRun: true });
		assert.equal(dry.dryRun, true);
		assert.equal(dry.totalImported, 1);
		assert.equal(dry.totalSkipped, 1);
		assert.equal(gemini.listServers().fetch, undefined);

		const applied = importClientConfigs(payload, { dryRun: false });
		assert.equal(applied.clients.length, 1);
		assert.equal(applied.totalImported, 1);
		assert.deepEqual(gemini.listServers().fetch, {
			command: "uvx",
			args: ["mcp-server-fetch"],
		});
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("syncClientServers supports server allowlist and prune while hasClientDiff tracks convergence", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-sync-prune-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData");
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	try {
		const source = getClientByType("gemini-cli");
		const target = getClientByType("continue");

		source.addServer("fetch", { command: "uvx", args: ["mcp-server-fetch"] });
		source.addServer("github", { command: "npx", args: ["-y", "github-mcp"] });
		target.addServer("legacy", { command: "node", args: ["legacy.js"] });

		const initialDiff = diffClientConfigs("gemini-cli", "continue");
		assert.equal(hasClientDiff(initialDiff), true);

		const selectiveDry = syncClientServers({
			from: "gemini-cli",
			to: "continue",
			servers: ["fetch"],
			prune: true,
			dryRun: true,
		});
		assert.equal(selectiveDry.sourceServerCount, 1);
		assert.deepEqual(selectiveDry.targets[0]?.synced, ["fetch"]);
		assert.deepEqual(selectiveDry.targets[0]?.pruned, ["legacy"]);
		assert.ok(target.listServers().legacy);
		assert.equal(target.listServers().fetch, undefined);

		const selectiveApply = syncClientServers({
			from: "gemini-cli",
			to: "continue",
			servers: ["fetch"],
			dryRun: false,
		});
		assert.deepEqual(selectiveApply.targets[0]?.synced, ["fetch"]);
		assert.equal(target.listServers().github, undefined);
		assert.ok(target.listServers().legacy);

		const fullPruned = syncClientServers({
			from: "gemini-cli",
			to: "continue",
			overwrite: true,
			prune: true,
			dryRun: false,
		});
		assert.deepEqual(fullPruned.targets[0]?.synced, ["fetch", "github"]);
		assert.deepEqual(fullPruned.targets[0]?.pruned, ["legacy"]);
		assert.equal(target.listServers().legacy, undefined);

		const convergedDiff = diffClientConfigs("gemini-cli", "continue");
		assert.equal(hasClientDiff(convergedDiff), false);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("exportPortableMcpServers and inspectClientStatus filter servers and detected clients", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-export-status-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData");
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	try {
		const gemini = getClientByType("gemini-cli");
		const cont = getClientByType("continue");
		gemini.addServer("fetch", { command: "uvx", args: ["mcp-server-fetch"] });
		gemini.addServer("github", { command: "npx", args: ["-y", "github-mcp"] });
		cont.addServer("postgres", { command: "npx", args: ["-y", "pg-mcp"] });

		const filteredSnap = exportClientConfigs(undefined, { servers: ["github", "postgres"] });
		assert.equal(filteredSnap.serverCount, 2);
		assert.equal(filteredSnap.clients["gemini-cli"]?.fetch, undefined);
		assert.ok(filteredSnap.clients["gemini-cli"]?.github);
		assert.ok(filteredSnap.clients.continue?.postgres);

		const portable = exportPortableMcpServers(undefined, { servers: ["fetch", "postgres"] });
		assert.equal(portable.serverCount, 2);
		assert.deepEqual(Object.keys(portable.mcpServers).sort(), ["fetch", "postgres"]);
		assert.deepEqual(portable.clients.sort(), ["continue", "gemini-cli"]);

		const detectedOnly = inspectClientStatus(undefined, { onlyDetected: true });
		assert.deepEqual(detectedOnly.map((e) => e.client).sort(), ["continue", "gemini-cli"]);

		const serverOnly = inspectClientStatus(undefined, { server: "postgres" });
		assert.equal(serverOnly.length, 1);
		assert.equal(serverOnly[0]?.client, "continue");
		assert.deepEqual(serverOnly[0]?.servers, ["postgres"]);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("buildMcpServerSnippet, filterServers noEnv/limit, and parsePositiveLimit validate cleanly", () => {
	const fetchServer = findServer("fetch");
	assert.ok(fetchServer);
	const snippet = buildMcpServerSnippet(fetchServer);
	assert.deepEqual(Object.keys(snippet.mcpServers), ["fetch"]);
	assert.deepEqual(snippet.mcpServers.fetch, fetchServer.config);

	const sample = [
		{
			name: "zero-env-a",
			package: "pkg-a",
			source: "npm",
			description: "Zero env A",
			category: "web",
			tags: [],
			author: "test",
			verified: true,
			config: { command: "npx", args: ["-y", "pkg-a"] },
		},
		{
			name: "zero-env-b",
			package: "pkg-b",
			source: "npm",
			description: "Zero env B",
			category: "web",
			tags: [],
			author: "test",
			verified: true,
			config: { command: "npx", args: ["-y", "pkg-b"], env: {} },
		},
		{
			name: "with-env",
			package: "pkg-c",
			source: "npm",
			description: "Requires token",
			category: "web",
			tags: [],
			author: "test",
			verified: true,
			config: { command: "npx", args: ["-y", "pkg-c"], env: { API_KEY: "x" } },
		},
	];

	assert.deepEqual(
		filterServers(sample, { noEnv: true }).map((s) => s.name),
		["zero-env-a", "zero-env-b"],
	);
	assert.deepEqual(
		filterServers(sample, { noEnv: true, limit: 1 }).map((s) => s.name),
		["zero-env-a"],
	);

	assert.equal(parsePositiveLimit(undefined), undefined);
	assert.equal(parsePositiveLimit("  "), undefined);
	assert.equal(parsePositiveLimit("5"), 5);
	assert.throws(() => parsePositiveLimit("0"), /Invalid --limit value/);
	assert.throws(() => parsePositiveLimit("abc"), /Invalid --limit value/);
	assert.throws(() => parsePositiveLimit("-2"), /Invalid --limit value/);

	assert.equal(isNoEnvFlag({ "no-env": false }), false);
	assert.equal(isNoEnvFlag({ env: false, "no-env": false }), true);
	assert.equal(isNoEnvFlag({ "no-env": true }), true);
});

test("filterBundles and exportBundleConfig --include filter bundles and exported servers", () => {
	const sampleBundles = [
		{
			name: "data-science",
			description: "Data bundle",
			category: "analytics",
			servers: ["filesystem", "postgres", "fetch"],
		},
		{
			name: "devops",
			description: "Ops bundle",
			category: "infrastructure",
			servers: ["docker", "kubectl", "github"],
		},
	];

	assert.deepEqual(
		filterBundles(sampleBundles, { server: "POSTGRES" }).map((b) => b.name),
		["data-science"],
	);
	assert.deepEqual(
		filterBundles(sampleBundles, { category: "infrastructure" }).map((b) => b.name),
		["devops"],
	);
	assert.deepEqual(filterBundles(sampleBundles, { server: "docker", category: "analytics" }), []);

	const includedOnly = exportBundleConfig("web-developer", ["fetch"], ["github", "fetch", "git"]);
	assert.ok(includedOnly);
	assert.deepEqual(Object.keys(includedOnly.mcpServers).sort(), ["git", "github"]);
});

test("parseCategorySort, filterAndSortCategories, and uninstall exit-code helpers behave as expected", () => {
	const summaries = [
		{ category: "ai", total: 2, verified: 2, servers: ["memory", "sequential-thinking"] },
		{ category: "web", total: 6, verified: 3, servers: ["fetch", "puppeteer"] },
		{ category: "database", total: 3, verified: 3, servers: ["postgres", "sqlite"] },
	];

	assert.equal(parseCategorySort(undefined), "name");
	assert.equal(parseCategorySort(" COUNT "), "count");
	assert.equal(parseCategorySort("verified"), "verified");
	assert.throws(() => parseCategorySort("stars"), /Invalid --sort value/);

	assert.equal(parseCategoryOrder(undefined), undefined);
	assert.equal(parseCategoryOrder(" ASC "), "asc");
	assert.equal(parseCategoryOrder("desc"), "desc");
	assert.throws(() => parseCategoryOrder("random"), /Invalid --order value/);

	assert.equal(parseMinCount(undefined), undefined);
	assert.equal(parseMinCount("  "), undefined);
	assert.equal(parseMinCount("3"), 3);
	assert.throws(() => parseMinCount("0"), /Invalid --min-count value/);
	assert.throws(() => parseMinCount("bad"), /Invalid --min-count value/);

	assert.deepEqual(
		filterAndSortCategories(summaries, { sort: "count", limit: 2 }).map((c) => c.category),
		["web", "database"],
	);
	assert.deepEqual(
		filterAndSortCategories(summaries, {
			minCount: 3,
			excludeCategory: "WEB, other",
			sort: "count",
		}).map((c) => c.category),
		["database"],
	);
	assert.deepEqual(
		filterAndSortCategories(summaries, { sort: "verified" }).map((c) => c.category),
		["web", "database", "ai"],
	);
	assert.deepEqual(
		filterAndSortCategories(summaries, { sort: "count", order: "asc" }).map((c) => c.category),
		["ai", "database", "web"],
	);
	assert.deepEqual(
		filterAndSortCategories(summaries, { sort: "name", order: "desc" }).map((c) => c.category),
		["web", "database", "ai"],
	);
	assert.deepEqual(
		filterAndSortCategories(summaries, { query: "postgres" }).map((c) => c.category),
		["database"],
	);

	assert.equal(hasPlannedRemoval([{ action: "skip" }, { action: "remove" }]), true);
	assert.equal(hasPlannedRemoval([{ action: "skip" }]), false);
	assert.equal(hasRemovedTarget([{ removed: false }, { removed: true }]), true);
	assert.equal(hasRemovedTarget([{ removed: false }]), false);
});

test("diffClientConfigs supports serverFilter, applyOnlyChanged, and install --direct bypasses mcpman", () => {
	assert.equal(parseServerFilter(undefined), undefined);
	assert.equal(parseServerFilter(" , "), undefined);
	assert.deepEqual(parseServerFilter(" github , postgres "), ["github", "postgres"]);

	assert.equal(
		shouldDelegateToMcpman({ asJson: false, direct: false, mcpmanInstalled: true }),
		true,
	);
	assert.equal(
		shouldDelegateToMcpman({ asJson: false, direct: true, mcpmanInstalled: true }),
		false,
	);
	assert.equal(
		shouldDelegateToMcpman({
			targetClient: "cursor",
			asJson: false,
			direct: false,
			mcpmanInstalled: true,
		}),
		false,
	);

	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-diff-filter-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	try {
		const gemini = getClientByType("gemini-cli");
		const opencode = getClientByType("opencode");
		gemini.addServer("fetch", { command: "npx", args: ["-y", "fetch"] });
		gemini.addServer("github", { command: "npx", args: ["-y", "github"] });
		opencode.addServer("fetch", { command: "npx", args: ["-y", "fetch"] });
		opencode.addServer("postgres", { command: "npx", args: ["-y", "postgres"] });

		const scoped = diffClientConfigs("gemini-cli", "opencode", ["fetch", "github"]);
		assert.deepEqual(scoped.identical, ["fetch"]);
		assert.deepEqual(scoped.onlyLeft, ["github"]);
		assert.deepEqual(scoped.onlyRight, []);

		const hiddenIdentical = applyOnlyChanged(scoped, true);
		assert.deepEqual(hiddenIdentical.identical, []);
		assert.deepEqual(hiddenIdentical.onlyLeft, ["github"]);

		const excluded = diffClientConfigs("gemini-cli", "opencode", undefined, ["github"]);
		assert.deepEqual(excluded.identical, ["fetch"]);
		assert.deepEqual(excluded.onlyLeft, []);
		assert.deepEqual(excluded.onlyRight, ["postgres"]);
		assert.deepEqual(summarizeClientDiff(excluded), {
			totalCompared: 2,
			onlyLeftCount: 0,
			onlyRightCount: 1,
			changedCount: 0,
			identicalCount: 1,
			hasDiff: true,
		});
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("runDoctor warns on hardcoded secret prefixes and filterDoctorReport narrows results", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-doctor-secrets-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevLocalAppData = process.env.LOCALAPPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData", "Roaming");
	process.env.LOCALAPPDATA = path.join(tmpHome, "AppData", "Local");
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	const synthToken = ["ghp", "McphubDoctorPlaintextTest0123456789"].join("_");

	try {
		const gemini = getClientByType("gemini-cli");
		gemini.addServer("healthy-node", { command: process.execPath, args: ["--version"] });
		gemini.addServer("leaky-server", {
			command: process.execPath,
			args: ["--version"],
			env: { GITHUB_TOKEN: synthToken },
		});

		const raw = runDoctor();
		assert.ok(raw.checkedClients > 1);
		assert.ok(raw.warnings >= 1);

		const detectedOnly = filterDoctorReport(raw, { detectedOnly: true });
		assert.ok(detectedOnly.clients.length < raw.checkedClients);
		assert.ok(detectedOnly.clients.every((c) => c.detected));
		assert.ok(detectedOnly.clients.some((c) => c.client === "gemini-cli"));

		const unhealthyOnly = filterDoctorReport(raw, { detectedOnly: true, unhealthyOnly: true });
		assert.equal(unhealthyOnly.clients.length, 1);
		assert.equal(unhealthyOnly.totalServers, 1);
		assert.equal(unhealthyOnly.warnings, 1);
		const diag = unhealthyOnly.clients[0]?.servers[0];
		assert.equal(diag?.name, "leaky-server");
		assert.ok(diag?.issues.some((i) => i.includes("hardcoded plaintext secret")));
		assert.ok(diag?.fixes.some((f) => f.includes("clawleak clean")));
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevLocalAppData === undefined) Reflect.deleteProperty(process.env, "LOCALAPPDATA");
		else process.env.LOCALAPPDATA = prevLocalAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("parseServerSort, sortServers, and filterServers sort before applying limit", () => {
	assert.equal(parseServerSort(undefined), undefined);
	assert.equal(parseServerSort(" VERIFIED "), "verified");
	assert.equal(parseServerSort("name"), "name");
	assert.equal(parseServerSort("category"), "category");
	assert.throws(() => parseServerSort("invalid"), /Invalid --sort/);

	const all = listAllServers();
	assert.ok(all.length >= 10);

	const verifiedFirst = filterServers(all, { sort: "verified", limit: 3 });
	assert.equal(verifiedFirst.length, 3);
	assert.ok(verifiedFirst.every((s) => s.verified));

	const [first, second] = sortServers(all, "name");
	assert.ok(first && second && first.name.localeCompare(second.name) <= 0);
});

test("hasStatusFailure and hasSyncDrift detect missing servers and sync drift cleanly", () => {
	assert.equal(
		hasStatusFailure([
			{ client: "cursor", displayName: "Cursor", detected: false, servers: [] },
			{ client: "vscode", displayName: "VS Code", detected: true, servers: ["github"] },
		]),
		false,
	);
	assert.equal(
		hasStatusFailure([{ client: "cursor", displayName: "Cursor", detected: false, servers: [] }]),
		true,
	);
	assert.equal(hasStatusFailure([], "github"), true);
	assert.equal(
		hasStatusFailure(
			[{ client: "cursor", displayName: "Cursor", detected: true, servers: ["github"] }],
			"github",
		),
		false,
	);

	assert.equal(
		hasSyncDrift({
			from: "cursor",
			sourceServerCount: 1,
			dryRun: true,
			overwrite: false,
			prune: false,
			targets: [
				{ client: "vscode", displayName: "VS Code", synced: [], skipped: ["a"], pruned: [] },
			],
		}),
		false,
	);
	assert.equal(
		hasSyncDrift({
			from: "cursor",
			sourceServerCount: 1,
			dryRun: true,
			overwrite: false,
			prune: true,
			targets: [
				{ client: "vscode", displayName: "VS Code", synced: [], skipped: [], pruned: ["old"] },
			],
		}),
		true,
	);
});

test("isEmptyExport and filterImportSnapshot gate empty exports and subset snapshot imports", () => {
	assert.equal(isEmptyExport(0), true);
	assert.equal(isEmptyExport(2), false);

	const mcpSnapshot = {
		mcpServers: {
			github: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"] },
			fetch: { command: "uvx", args: ["mcp-server-fetch"] },
		},
	};
	const filteredMcp = filterImportSnapshot(mcpSnapshot, ["fetch"]) as {
		mcpServers: Record<string, unknown>;
	};
	assert.deepEqual(Object.keys(filteredMcp.mcpServers), ["fetch"]);
	assert.deepEqual(Object.keys(mcpSnapshot.mcpServers), ["github", "fetch"]);

	const fullSnapshot = {
		schemaVersion: 1,
		exportedAt: "2026-11-30T00:00:00Z",
		clients: {
			cursor: {
				github: { command: "npx", args: ["-y", "a"] },
				postgres: { command: "npx", args: ["-y", "b"] },
			},
		},
		serverCount: 2,
	};
	const filteredFull = filterImportSnapshot(fullSnapshot, ["github"]) as {
		clients: Record<string, Record<string, unknown>>;
	};
	assert.deepEqual(Object.keys(filteredFull.clients.cursor ?? {}), ["github"]);
});

test("parseClientFilter, parseEnvOverrides, and applyServerEnv handle multi-client and env overrides", () => {
	const valid = getValidClientTypes();
	assert.deepEqual(parseClientFilter(undefined, valid), []);
	assert.deepEqual(parseClientFilter("cursor, vscode , cursor", valid), ["cursor", "vscode"]);
	assert.throws(() => parseClientFilter("cursor,nonexistent", valid), /Unknown client/);

	const envMap = parseEnvOverrides(["TOKEN=abc=123", "MODE=strict"]);
	assert.deepEqual(envMap, { TOKEN: "abc=123", MODE: "strict" });
	assert.throws(() => parseEnvOverrides("MISSING_EQUALS"), /Invalid --env/);
	assert.throws(() => parseEnvOverrides("__proto__=bad"), /Invalid environment variable/);

	const orig = { command: "npx", args: ["-y", "srv"], env: { MODE: "dev", EXISTING: "1" } };
	const updated = applyServerEnv(orig, envMap);
	assert.deepEqual(updated.env, { MODE: "strict", EXISTING: "1", TOKEN: "abc=123" });
	assert.deepEqual(orig.env, { MODE: "dev", EXISTING: "1" });
});

test("buildBundleMcpSnippet creates a multi-server mcpServers payload without mutating inputs", () => {
	const snippet = buildBundleMcpSnippet([
		{
			name: "github",
			description: "GitHub MCP",
			package: "@modelcontextprotocol/server-github",
			source: "npm",
			category: "dev",
			author: "MCP",
			verified: true,
			config: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"] },
		},
		{
			name: "fetch",
			description: "Fetch MCP",
			package: "mcp-server-fetch",
			source: "pypi",
			category: "web",
			author: "MCP",
			verified: true,
			config: { command: "uvx", args: ["mcp-server-fetch"] },
		},
	]);
	assert.deepEqual(Object.keys(snippet.mcpServers), ["github", "fetch"]);
	assert.equal(snippet.mcpServers.github?.command, "npx");
	assert.equal(snippet.mcpServers.fetch?.command, "uvx");
});

test("parseCsvFilter, multi-tag/source filterServers, and shouldFailEmptySearch behave consistently", () => {
	assert.deepEqual(parseCsvFilter(undefined), []);
	assert.deepEqual(parseCsvFilter(" db, SQL ,db, "), ["db", "sql"]);

	const sample = [
		{
			name: "pg",
			description: "Postgres MCP",
			package: "@org/pg",
			source: "npm",
			category: "database",
			tags: ["sql", "postgres"],
			author: "MCP",
			verified: true,
			config: { command: "npx", args: ["-y", "@org/pg"] },
		},
		{
			name: "qdrant",
			description: "Qdrant MCP",
			package: "mcp-server-qdrant",
			source: "pypi",
			category: "database",
			tags: ["vector"],
			author: "Qdrant",
			verified: true,
			config: { command: "uvx", args: ["mcp-server-qdrant"] },
		},
		{
			name: "git-docker",
			description: "Git Docker MCP",
			package: "mcp/git",
			source: "docker",
			category: "developer-tools",
			tags: ["git"],
			author: "MCP",
			verified: true,
			config: { command: "docker", args: ["run", "mcp/git"] },
		},
	];

	assert.deepEqual(
		filterServers(sample, { tag: "sql, VECTOR" }).map((s) => s.name),
		["pg", "qdrant"],
	);
	assert.deepEqual(
		filterServers(sample, { source: "npm,docker" }).map((s) => s.name),
		["pg", "git-docker"],
	);
	assert.deepEqual(
		filterServers(sample, { tag: "vector", source: "pypi,docker" }).map((s) => s.name),
		["qdrant"],
	);

	assert.equal(shouldFailEmptySearch(0, true), true);
	assert.equal(shouldFailEmptySearch(2, true), false);
	assert.equal(shouldFailEmptySearch(0, false), false);
});

test("buildEnvTemplate formats sorted .env lines and handles servers without env", () => {
	const withEnv = buildEnvTemplate({
		name: "postgres",
		description: "Postgres MCP",
		package: "@modelcontextprotocol/server-postgres",
		source: "npm",
		category: "database",
		tags: ["sql"],
		author: "MCP",
		verified: true,
		config: {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-postgres"],
			env: {
				PGUSER: "readonly",
				DATABASE_URL: "postgresql://localhost:5432/app",
			},
		},
	});
	assert.equal(
		withEnv,
		[
			"# .env template for postgres (@modelcontextprotocol/server-postgres)",
			"DATABASE_URL=postgresql://localhost:5432/app",
			"PGUSER=readonly",
			"",
		].join("\n"),
	);

	const noEnv = buildEnvTemplate({
		name: "fetch",
		description: "Fetch MCP",
		package: "mcp-server-fetch",
		source: "pypi",
		category: "web",
		tags: [],
		author: "MCP",
		verified: true,
		config: { command: "uvx", args: ["mcp-server-fetch"] },
	});
	assert.equal(noEnv, "# No environment variables required for fetch\n");
});

test("buildBundleEnvTemplate and collectBundleEnvSummary aggregate multi-server env templates cleanly", () => {
	const postgres = {
		name: "postgres",
		description: "Postgres MCP",
		package: "@modelcontextprotocol/server-postgres",
		source: "npm",
		category: "database",
		tags: [],
		author: "MCP",
		verified: true,
		config: {
			command: "npx",
			env: {
				PGUSER: "readonly",
				DATABASE_URL: "postgresql://localhost:5432/app",
			},
		},
	};
	const github = {
		name: "github",
		description: "GitHub MCP",
		package: "@modelcontextprotocol/server-github",
		source: "npm",
		category: "developer-tools",
		tags: [],
		author: "MCP",
		verified: true,
		config: {
			command: "npx",
			env: { GITHUB_PERSONAL_ACCESS_TOKEN: "<token>" },
		},
	};
	const fetchSrv = {
		name: "fetch",
		description: "Fetch MCP",
		package: "mcp-server-fetch",
		source: "pypi",
		category: "web",
		tags: [],
		author: "MCP",
		verified: true,
		config: { command: "uvx", args: ["mcp-server-fetch"] },
	};

	const template = buildBundleEnvTemplate("devops", [postgres, fetchSrv, github]);
	assert.equal(
		template,
		[
			"# .env template for bundle devops",
			"",
			"# postgres (@modelcontextprotocol/server-postgres)",
			"DATABASE_URL=postgresql://localhost:5432/app",
			"PGUSER=readonly",
			"",
			"# github (@modelcontextprotocol/server-github)",
			"GITHUB_PERSONAL_ACCESS_TOKEN=<token>",
			"",
		].join("\n"),
	);

	assert.deepEqual(collectBundleEnvSummary([postgres, fetchSrv, github]), {
		keys: ["DATABASE_URL", "GITHUB_PERSONAL_ACCESS_TOKEN", "PGUSER"],
		envByServer: {
			postgres: {
				DATABASE_URL: "postgresql://localhost:5432/app",
				PGUSER: "readonly",
			},
			github: {
				GITHUB_PERSONAL_ACCESS_TOKEN: "<token>",
			},
		},
	});

	assert.equal(
		buildBundleEnvTemplate("web-lite", [fetchSrv]),
		"# No environment variables required for bundle web-lite\n",
	);
});

test("doctor supports multi-client runDoctor and parseDoctorTransport filtering", () => {
	assert.equal(parseDoctorTransport(undefined), undefined);
	assert.equal(parseDoctorTransport("STDIO"), "stdio");
	assert.equal(parseDoctorTransport("remote"), "remote");
	assert.equal(parseDoctorTransport("invalid"), "invalid");
	assert.throws(() => parseDoctorTransport("websocket"), /Invalid --transport/);

	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-doctor-multi-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData");
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	try {
		const gemini = getClientByType("gemini-cli");
		const opencode = getClientByType("opencode");
		gemini.addServer("ok-node", { command: process.execPath, args: ["--version"] });
		gemini.addServer("bad-url", { type: "http", url: "ftp://invalid.local" });
		opencode.addServer("remote-ok", { type: "http", url: "https://mcp.example.com/sse" });

		const multi = runDoctor(["gemini-cli", "opencode"]);
		assert.equal(multi.checkedClients, 2);
		assert.equal(multi.totalServers, 3);

		const remoteOnly = filterDoctorReport(multi, { transport: "remote" });
		assert.equal(remoteOnly.checkedClients, 2);
		assert.equal(remoteOnly.totalServers, 2);
		assert.equal(remoteOnly.healthy, 1);
		assert.equal(remoteOnly.errors, 1);

		const stdioOnly = filterDoctorReport(multi, { transport: "stdio" });
		assert.equal(stdioOnly.checkedClients, 1);
		assert.equal(stdioOnly.clients[0]?.client, "gemini-cli");
		assert.equal(stdioOnly.totalServers, 1);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("inspectClientStatus supports multi-client arrays, comma-separated --server, and onlyConfigured", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-status-multi-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData");
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	try {
		const gemini = getClientByType("gemini-cli");
		const opencode = getClientByType("opencode");
		const cont = getClientByType("continue");
		gemini.addServer("github", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-github"],
		});
		gemini.addServer("fetch", { command: "uvx", args: ["mcp-server-fetch"] });
		opencode.addServer("postgres", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-postgres"],
		});
		// continue config file exists with 0 servers
		cont.addServer("temp", { command: "node", args: ["temp.js"] });
		cont.removeServer("temp");

		const nonEmpty = inspectClientStatus(["gemini-cli", "opencode", "continue"], {
			onlyConfigured: true,
		});
		assert.deepEqual(
			nonEmpty.map((e) => e.client),
			["gemini-cli", "opencode"],
		);

		const multiServer = inspectClientStatus(["gemini-cli", "opencode"], {
			server: "github,postgres",
		});
		assert.deepEqual(multiServer[0]?.servers, ["github"]);
		assert.deepEqual(multiServer[1]?.servers, ["postgres"]);
		assert.equal(hasStatusFailure(multiServer, "github,postgres"), false);
		assert.equal(hasStatusFailure([], "github,postgres"), true);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("exportClientConfigs and exportPortableMcpServers support excludeServers and parseExportServerList", () => {
	assert.deepEqual(parseExportServerList(" github, fetch , , "), ["github", "fetch"]);
	assert.deepEqual(parseExportServerList(undefined), []);

	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-export-excl-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData");
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	try {
		const gemini = getClientByType("gemini-cli");
		gemini.addServer("github", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-github"],
		});
		gemini.addServer("fetch", { command: "uvx", args: ["mcp-server-fetch"] });
		gemini.addServer("memory", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-memory"],
		});

		const snap = exportClientConfigs("gemini-cli", { excludeServers: ["memory"] });
		assert.equal(snap.serverCount, 2);
		assert.deepEqual(Object.keys(snap.clients["gemini-cli"] ?? {}).sort(), ["fetch", "github"]);

		const portable = exportPortableMcpServers("gemini-cli", {
			servers: ["github", "memory"],
			excludeServers: ["memory"],
		});
		assert.equal(portable.serverCount, 1);
		assert.deepEqual(Object.keys(portable.mcpServers), ["github"]);
		assert.equal(isEmptyExport(0), true);
		assert.equal(APP_VERSION, "0.71.0");
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("filterDoctorReport supports excludeServers alongside parseExportServerList", () => {
	const excludeServers = parseExportServerList(" memory , , memory ");
	assert.deepEqual(excludeServers, ["memory", "memory"]);

	const rawReport = {
		checkedClients: 2,
		detectedClients: 2,
		totalServers: 3,
		healthy: 2,
		warnings: 1,
		errors: 0,
		clients: [
			{
				client: "gemini-cli" as const,
				displayName: "Gemini CLI",
				detected: true,
				servers: [
					{
						name: "github",
						transport: "stdio" as const,
						status: "healthy" as const,
						issues: [],
						fixes: [],
					},
					{
						name: "memory",
						transport: "stdio" as const,
						status: "warning" as const,
						issues: ["warn"],
						fixes: [],
					},
				],
			},
			{
				client: "cursor" as const,
				displayName: "Cursor",
				detected: true,
				servers: [
					{
						name: "memory",
						transport: "stdio" as const,
						status: "healthy" as const,
						issues: [],
						fixes: [],
					},
				],
			},
		],
	};

	const filtered = filterDoctorReport(rawReport, { excludeServers });
	assert.equal(filtered.checkedClients, 1);
	assert.equal(filtered.totalServers, 1);
	assert.equal(filtered.warnings, 0);
	assert.equal(filtered.healthy, 1);
	assert.deepEqual(
		filtered.clients.map((c) => c.client),
		["gemini-cli"],
	);
	assert.deepEqual(
		filtered.clients[0]?.servers.map((s) => s.name),
		["github"],
	);
});

test("inspectClientStatus supports excludeServers alongside multi-client and --server filtering", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-wave32-status-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;

	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData");
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	try {
		const gemini = getClientByType("gemini-cli");
		gemini.addServer("github", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-github"],
		});
		gemini.addServer("memory", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-memory"],
		});

		const opencode = getClientByType("opencode");
		opencode.addServer("memory", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-memory"],
		});

		const entries = inspectClientStatus(["gemini-cli", "opencode"], {
			excludeServers: ["memory"],
		});
		assert.deepEqual(
			entries.map((e) => ({ client: e.client, servers: e.servers })),
			[{ client: "gemini-cli", servers: ["github"] }],
		);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("syncClientServers excludeServers skips copying and preserves excluded target entries on prune", () => {
	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-wave33-sync-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;

	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData");
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");

	try {
		const gemini = getClientByType("gemini-cli");
		gemini.addServer("github", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-github"],
		});
		gemini.addServer("secret-mcp", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-secret"],
		});

		const opencode = getClientByType("opencode");
		opencode.addServer("local-only", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-local"],
		});
		opencode.addServer("stale-server", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-stale"],
		});

		const report = syncClientServers({
			from: "gemini-cli",
			to: "opencode",
			prune: true,
			excludeServers: ["Secret-MCP", "local-only"],
		});

		assert.equal(report.sourceServerCount, 1);
		assert.deepEqual(report.targets[0]?.synced, ["github"]);
		assert.deepEqual(report.targets[0]?.pruned, ["stale-server"]);
		assert.deepEqual(Object.keys(opencode.listServers()).sort(), ["github", "local-only"]);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("filterImportSnapshot supports excludeServers across mcpServers and client snapshots", () => {
	const mcpSnapshot = {
		mcpServers: {
			github: { command: "npx", args: ["-y", "server-github"] },
			memory: { command: "npx", args: ["-y", "server-memory"] },
			postgres: { command: "npx", args: ["-y", "server-postgres"] },
		},
	};
	const excludedMcp = filterImportSnapshot(mcpSnapshot, [], ["Memory"]) as {
		mcpServers: Record<string, unknown>;
	};
	assert.deepEqual(Object.keys(excludedMcp.mcpServers).sort(), ["github", "postgres"]);

	const clientSnapshot = {
		clients: {
			cursor: {
				github: { command: "npx" },
				memory: { command: "npx" },
				postgres: { command: "npx" },
			},
			vscode: {
				memory: { command: "npx" },
				fetch: { command: "npx" },
			},
		},
	};
	const combined = filterImportSnapshot(
		clientSnapshot,
		["github", "memory", "fetch"],
		["MEMORY"],
	) as {
		clients: Record<string, Record<string, unknown>>;
	};
	assert.deepEqual(Object.keys(combined.clients.cursor ?? {}), ["github"]);
	assert.deepEqual(Object.keys(combined.clients.vscode ?? {}), ["fetch"]);
});

test("filterServers supports exclude CSV across list and search cleanly", () => {
	const dbServers = filterServers(searchServers("database"), {});
	assert.ok(dbServers.length >= 2);
	const firstTarget = dbServers[0]?.name ?? "";
	const excluded = filterServers(dbServers, {
		exclude: ` ${firstTarget.toUpperCase()} , , missing `,
	});
	assert.equal(excluded.length, dbServers.length - 1);
	assert.equal(
		excluded.some((s) => s.name === firstTarget),
		false,
	);
	assert.equal(APP_VERSION, "0.71.0");
});

test("filterBundles supports exclude CSV and search query cleanly", () => {
	const sampleBundles = [
		{
			name: "data-science",
			description: "Data analysis & SQL bundle",
			category: "analytics",
			servers: ["filesystem", "postgres", "fetch"],
		},
		{
			name: "devops",
			description: "Ops & infra bundle",
			category: "infrastructure",
			servers: ["docker", "kubectl", "github"],
		},
		{
			name: "full-stack",
			description: "Web + DB bundle",
			category: "development",
			servers: ["postgres", "docker", "github"],
		},
	];

	assert.deepEqual(
		filterBundles(sampleBundles, { exclude: " DevOps , , missing " }).map((b) => b.name),
		["data-science", "full-stack"],
	);
	assert.deepEqual(
		filterBundles(sampleBundles, { query: "POSTGRES", exclude: "full-stack" }).map((b) => b.name),
		["data-science"],
	);
	assert.deepEqual(
		filterBundles(sampleBundles, { query: "infra" }).map((b) => b.name),
		["devops"],
	);
	assert.deepEqual(
		filterBundles(sampleBundles, { category: "analytics", exclude: "data-science" }),
		[],
	);

	assert.equal(parseBundleSort(undefined), "name");
	assert.equal(parseBundleSort("SERVERS"), "servers");
	assert.throws(() => parseBundleSort("bogus"), /Invalid --sort value/);

	assert.deepEqual(
		filterBundles(sampleBundles, { sort: "servers" }).map((b) => b.name),
		["data-science", "devops", "full-stack"],
	);
	const variedBundles = [
		{ ...sampleBundles[0], name: "alpha-3", servers: ["a", "b", "c"] },
		{ ...sampleBundles[1], name: "beta-1", servers: ["a"] },
		{ ...sampleBundles[2], name: "gamma-2", servers: ["a", "b"] },
	];
	assert.deepEqual(
		filterBundles(variedBundles, { sort: "servers", order: "desc", limit: 2 }).map((b) => b.name),
		["alpha-3", "gamma-2"],
	);
	assert.deepEqual(
		filterBundles(variedBundles, { sort: "servers", order: "asc", limit: 2 }).map((b) => b.name),
		["beta-1", "gamma-2"],
	);
	assert.deepEqual(
		filterBundles(variedBundles, { order: "desc", limit: 2 }).map((b) => b.name),
		["gamma-2", "beta-1"],
	);
});

test("filterServers and sortServers support --order asc|desc across list and search cleanly", () => {
	assert.equal(APP_VERSION, "0.71.0");
	const orderedSample = filterServers(
		[
			{
				name: "alpha",
				displayName: "Alpha",
				description: "Alpha",
				category: "ai",
				verified: true,
				source: "npm",
				config: { command: "npx", args: ["-y", "a"] },
			},
			{
				name: "beta",
				displayName: "Beta",
				description: "Beta",
				category: "web",
				verified: false,
				source: "npm",
				config: { command: "npx", args: ["-y", "b"] },
			},
			{
				name: "gamma",
				displayName: "Gamma",
				description: "Gamma",
				category: "database",
				verified: false,
				source: "npm",
				config: { command: "npx", args: ["-y", "g"] },
			},
		],
		{ sort: "name", order: "desc", limit: 2 },
	);
	assert.deepEqual(
		orderedSample.map((s) => s.name),
		["gamma", "beta"],
	);
	assert.deepEqual(
		sortServers(orderedSample, "category", "asc").map((s) => s.name),
		["gamma", "beta"],
	);
	assert.deepEqual(
		filterServers(searchServers("database"), { sort: "verified", order: "asc", limit: 2 }).length,
		2,
	);
});

test("filterDoctorReport supports onlyErrors to isolate error diagnostics cleanly", () => {
	assert.equal(APP_VERSION, "0.71.0");
	const sample = {
		checkedClients: 2,
		detectedClients: 2,
		totalServers: 3,
		healthy: 1,
		warnings: 1,
		errors: 1,
		clients: [
			{
				client: "cursor" as const,
				displayName: "Cursor",
				detected: true,
				servers: [
					{
						name: "ok-srv",
						transport: "stdio" as const,
						status: "healthy" as const,
						issues: [],
						fixes: [],
					},
					{
						name: "warn-srv",
						transport: "stdio" as const,
						status: "warning" as const,
						issues: ["placeholder"],
						fixes: ["fix"],
					},
				],
			},
			{
				client: "vscode" as const,
				displayName: "VS Code",
				detected: true,
				servers: [
					{
						name: "err-srv",
						transport: "remote" as const,
						status: "error" as const,
						issues: ["bad url"],
						fixes: ["use https"],
					},
				],
			},
		],
	};
	const errorsOnly = filterDoctorReport(sample, { onlyErrors: true });
	assert.equal(errorsOnly.totalServers, 1);
	assert.equal(errorsOnly.errors, 1);
	assert.equal(errorsOnly.warnings, 0);
	assert.equal(errorsOnly.healthy, 0);
	assert.equal(errorsOnly.clients.length, 1);
	assert.equal(errorsOnly.clients[0]?.servers[0]?.name, "err-srv");
});

test("hasImportedChanges and importCommand --exit-code detect import drift cleanly", () => {
	assert.equal(hasImportedChanges({ totalImported: 0 }), false);
	assert.equal(hasImportedChanges({ totalImported: 1 }), true);
	assert.equal(hasImportedChanges({ totalImported: 3 }), true);
	assert.equal(importCommand.args["exit-code"]?.type, "boolean");
	assert.equal(importCommand.args["exit-code"]?.default, false);
});

test("security-auditor flags plaintext secrets, http endpoints, unpinned npx packages, broad roots, and exposes auditCommand", () => {
	assert.equal(APP_VERSION, "0.71.0");
	assert.equal(auditCommand.meta?.name, "audit");
	assert.equal(auditCommand.args?.["fail-on"]?.type, "string");
	assert.equal(parseAuditSeverity("HIGH"), "high");
	assert.throws(() => parseAuditSeverity("critical"), /Invalid severity/);

	assert.equal(isInsecureRemoteHttp("http://mcp.example.com/sse"), true);
	assert.equal(isInsecureRemoteHttp("http://localhost:8080/mcp"), false);
	assert.equal(isInsecureRemoteHttp("https://mcp.example.com/sse"), false);

	assert.equal(extractUnpinnedPackage("npx", ["-y", "@playwright/mcp"]), "@playwright/mcp");
	assert.equal(extractUnpinnedPackage("npx", ["-y", "@playwright/mcp@0.0.86"]), null);
	assert.equal(extractUnpinnedPackage("uvx", ["mcp-server-git"]), null);

	const syntheticGithubToken = ["ghp", "AuditSecretToken0123456789abcdef0123"].join("_");
	const risky = auditServerEntry("custom-risky", {
		command: "npx",
		args: ["-y", "custom-mcp", "/", `--token=${syntheticGithubToken}`],
		env: { GITHUB_TOKEN: syntheticGithubToken },
	});
	const codes = risky.findings.map((f) => f.code);
	assert.ok(codes.includes("plaintext-secret-env"));
	assert.ok(codes.includes("plaintext-secret-arg"));
	assert.ok(codes.includes("broad-filesystem-root"));
	assert.ok(codes.includes("unpinned-npx-package"));
	assert.ok(codes.includes("unverified-registry-entry"));
	assert.equal(risky.verifiedInRegistry, false);
	assert.equal(risky.highestSeverity, "high");
	assert.ok(risky.score < 50);

	const cleanPinned = auditServerEntry("playwright", {
		command: "npx",
		args: ["-y", "@playwright/mcp@0.0.86"],
		env: { API_KEY: "${MY_PLAYWRIGHT_KEY}" },
	});
	assert.equal(cleanPinned.verifiedInRegistry, true);
	assert.equal(cleanPinned.registryCategory, "web");
	assert.deepEqual(cleanPinned.findings, []);
	assert.equal(cleanPinned.score, 100);

	const httpServer = auditServerEntry("github", {
		url: "http://remote.example.com/mcp",
	});
	assert.ok(httpServer.findings.some((f) => f.code === "insecure-remote-http"));

	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-audit-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = path.join(tmpHome, "AppData", "Roaming");
	Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");

	try {
		const gemini = getClientByType("gemini-cli");
		gemini.addServer("playwright", {
			command: "npx",
			args: ["-y", "@playwright/mcp@0.0.86"],
			env: {},
		});
		gemini.addServer("custom-leak", {
			command: "npx",
			args: ["-y", "custom-pkg"],
			env: { OPENAI_API_KEY: syntheticGithubToken },
		});

		const report = runSecurityAudit({
			clients: ["gemini-cli"],
			minSeverity: "medium",
			onlyFindings: true,
		});
		assert.equal(report.totalServers, 1);
		assert.equal(report.counts.high, 1);
		assert.equal(report.counts.low, 0);
		assert.equal(shouldFailAudit(report, "high"), true);
		assert.equal(shouldFailAudit(report, undefined), false);

		const fullReport = runSecurityAudit({
			clients: ["gemini-cli"],
			excludeServers: ["custom-leak"],
		});
		assert.equal(fullReport.totalServers, 1);
		assert.equal(fullReport.passedServers, 1);
		assert.equal(fullReport.securityScore, 100);
		assert.equal(shouldFailAudit(fullReport, "low"), false);
	} finally {
		if (prevHome !== undefined) process.env.HOME = prevHome;
		else Reflect.deleteProperty(process.env, "HOME");
		if (prevUserProfile !== undefined) process.env.USERPROFILE = prevUserProfile;
		else Reflect.deleteProperty(process.env, "USERPROFILE");
		if (prevAppData !== undefined) process.env.APPDATA = prevAppData;
		else Reflect.deleteProperty(process.env, "APPDATA");
		if (prevXdg !== undefined) process.env.XDG_CONFIG_HOME = prevXdg;
	}
});

test("v0.42.0 curated registry expansion includes 48+ servers and web-research bundle", () => {
	const servers = listAllServers();
	assert.ok(servers.length >= 48, `expected >=48 servers, got ${servers.length}`);
	for (const name of ["playwright", "firecrawl", "exa", "upstash", "redis"]) {
		const entry = findServer(name);
		assert.ok(entry, `missing curated server ${name}`);
		assert.equal(entry.verified, true);
	}
	const bundle = findBundle("web-research");
	assert.ok(bundle, "missing web-research bundle");
	const resolved = resolveBundleServers(bundle);
	assert.equal(resolved.length, bundle.servers.length);
});

test("v0.43.0 formatAuditSarif emits valid SARIF 2.1.0 schema and expanded 52+ server catalog", () => {
	const servers = listAllServers();
	assert.ok(servers.length >= 52, `expected >=52 servers, got ${servers.length}`);
	for (const name of ["cloudflare", "grafana", "mongodb", "qdrant"]) {
		const entry = findServer(name);
		assert.ok(entry, `missing curated server ${name}`);
		assert.equal(entry.verified, true);
	}

	const sampleReport = {
		checkedClients: 1,
		detectedClients: 1,
		totalServers: 1,
		verifiedServers: 0,
		passedServers: 0,
		securityScore: 45,
		counts: { high: 1, medium: 1, low: 1 },
		clients: [
			{
				client: "cursor" as const,
				displayName: "Cursor",
				detected: true,
				servers: [
					{
						name: "custom-leak",
						transport: "remote" as const,
						verifiedInRegistry: false,
						score: 45,
						highestSeverity: "high" as const,
						findings: [
							{
								code: "plaintext-secret-env" as const,
								severity: "high" as const,
								message: "Hardcoded API key",
								remediation: "Use ${OPENAI_API_KEY}",
							},
							{
								code: "unpinned-npx-package" as const,
								severity: "medium" as const,
								message: "Missing package version pin",
								remediation: "Pin @version",
							},
							{
								code: "unverified-registry-entry" as const,
								severity: "low" as const,
								message: "Not in verified registry",
								remediation: "Verify package",
							},
						],
					},
				],
			},
		],
	};

	const sarif = formatAuditSarif(sampleReport, "0.61.0") as {
		version: string;
		runs: Array<{
			tool: { driver: { name: string; version: string; rules: Array<{ id: string }> } };
			results: Array<{ ruleId: string; level: string }>;
		}>;
	};
	assert.equal(sarif.version, "2.1.0");
	assert.equal(sarif.runs[0]?.tool.driver.name, "mcphub");
	assert.equal(sarif.runs[0]?.tool.driver.version, "0.61.0");
	assert.equal(sarif.runs[0]?.tool.driver.rules.length, 6);
	assert.deepEqual(
		sarif.runs[0]?.results.map((r) => [r.ruleId, r.level]),
		[
			["plaintext-secret-env", "error"],
			["unpinned-npx-package", "warning"],
			["unverified-registry-entry", "note"],
		],
	);
});

test("v0.44.0 formatDoctorMarkdown renders client/server diagnostics and optional fix hints", () => {
	const sample: DoctorReport = {
		checkedClients: 2,
		detectedClients: 1,
		totalServers: 2,
		healthy: 1,
		warnings: 1,
		errors: 0,
		clients: [
			{
				client: "claude-desktop",
				displayName: "Claude Desktop",
				detected: true,
				servers: [
					{
						name: "filesystem",
						transport: "stdio",
						status: "healthy",
						issues: [],
						fixes: [],
					},
					{
						name: "github",
						transport: "stdio",
						status: "warning",
						issues: ['Environment variable "GITHUB_TOKEN" appears unset or placeholder'],
						fixes: ['Set environment variable "GITHUB_TOKEN" to a valid value in client config'],
					},
				],
			},
			{
				client: "cursor",
				displayName: "Cursor",
				detected: false,
				servers: [],
			},
		],
	};

	const mdPlain = formatDoctorMarkdown(sample);
	assert.match(mdPlain, /## mcphub Doctor Report/);
	assert.match(mdPlain, /`1\/2`/);
	assert.match(
		mdPlain,
		/\| Claude Desktop \| `filesystem` \| `stdio` \| `HEALTHY` \| No issues \|/,
	);
	assert.match(
		mdPlain,
		/`WARNING` \| Environment variable "GITHUB_TOKEN" appears unset or placeholder \|/,
	);
	assert.ok(!mdPlain.includes("Hint:"));

	const mdWithHints = formatDoctorMarkdown(sample, { showFixHints: true });
	assert.match(mdWithHints, /_\(Hint: Set environment variable "GITHUB_TOKEN"/);

	const emptyReport: DoctorReport = {
		checkedClients: 1,
		detectedClients: 0,
		totalServers: 0,
		healthy: 0,
		warnings: 0,
		errors: 0,
		clients: [],
	};
	assert.match(formatDoctorMarkdown(emptyReport), /No supported AI clients detected\./);
});

test("v0.46.0 summarizeClientStatus and formatStatusMarkdown render client status tables", () => {
	assert.equal(APP_VERSION, "0.71.0");
	const entries = [
		{
			client: "claude-desktop" as const,
			displayName: "Claude Desktop",
			detected: true,
			servers: ["filesystem", "github"],
		},
		{
			client: "cursor" as const,
			displayName: "Cursor",
			detected: false,
			servers: [],
		},
	];

	const summary = summarizeClientStatus(entries);
	assert.deepEqual(summary, {
		checkedClients: 2,
		detectedClients: 1,
		configuredClients: 1,
		totalServers: 2,
	});

	const mdFull = formatStatusMarkdown(entries);
	assert.match(mdFull, /## mcphub Client Status Report/);
	assert.match(mdFull, /- \*\*Clients Detected:\*\* `1\/2`/);
	assert.match(mdFull, /- \*\*Configured Clients:\*\* `1`/);
	assert.match(mdFull, /- \*\*Configured Servers:\*\* `2`/);
	assert.match(mdFull, /\| Claude Desktop \| `yes` \| 2 \| `filesystem`, `github` \|/);
	assert.match(mdFull, /\| Cursor \| `no` \| 0 \| — \|/);

	const mdSummaryOnly = formatStatusMarkdown(entries, { summaryOnly: true });
	assert.match(mdSummaryOnly, /## mcphub Client Status Report/);
	assert.ok(!mdSummaryOnly.includes("| Client | Detected |"));

	const mdEmpty = formatStatusMarkdown([]);
	assert.match(mdEmpty, /No matching AI clients found\./);
});

test("v0.46.0 formatDiffMarkdown and diffCommand support --markdown, -o/--output, and --summary-only", () => {
	assert.equal(APP_VERSION, "0.71.0");
	const sample: ClientDiffReport = {
		left: "cursor",
		leftDisplayName: "Cursor",
		right: "vscode",
		rightDisplayName: "VS Code",
		onlyLeft: ["alpha|edge"],
		onlyRight: ["beta"],
		changed: [{ name: "drifted", fields: ["args", "env"] }],
		identical: ["shared"],
	};

	const mdFull = formatDiffMarkdown(sample);
	assert.match(mdFull, /## mcphub Client Diff Report/);
	assert.match(mdFull, /- \*\*Comparison:\*\* `Cursor` \(`cursor`\) vs `VS Code` \(`vscode`\)/);
	assert.match(mdFull, /- \*\*Servers Compared:\*\* `4`/);
	assert.match(mdFull, /- \*\*Identical:\*\* `1`/);
	assert.match(mdFull, /- \*\*Only in cursor:\*\* `1`/);
	assert.match(mdFull, /- \*\*Only in vscode:\*\* `1`/);
	assert.match(mdFull, /- \*\*Changed:\*\* `1`/);
	assert.match(mdFull, /- \*\*Drift Detected:\*\* `yes`/);
	assert.match(mdFull, /\| `alpha\\|edge` \| only-left \| Only in `cursor` \|/);
	assert.match(mdFull, /\| `beta` \| only-right \| Only in `vscode` \|/);
	assert.match(mdFull, /\| `drifted` \| changed \| Differing fields: `args`, `env` \|/);
	assert.match(mdFull, /\| `shared` \| identical \| In sync \|/);

	const mdSummaryOnly = formatDiffMarkdown(sample, { summaryOnly: true });
	assert.match(mdSummaryOnly, /## mcphub Client Diff Report/);
	assert.ok(!mdSummaryOnly.includes("| Server | Status | Details |"));

	const inSync: ClientDiffReport = {
		left: "cursor",
		leftDisplayName: "Cursor",
		right: "vscode",
		rightDisplayName: "VS Code",
		onlyLeft: [],
		onlyRight: [],
		changed: [],
		identical: ["shared"],
	};
	assert.match(
		formatDiffMarkdown(inSync),
		/Both clients are in sync across all compared servers\./,
	);
	assert.match(formatDiffMarkdown({ ...inSync, identical: [] }), /No configured MCP servers/);

	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-diff-md-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevLocalAppData = process.env.LOCALAPPDATA;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = tmpHome;
	process.env.LOCALAPPDATA = tmpHome;
	try {
		const cursor = getClientByType("cursor");
		const vscode = getClientByType("vscode");
		cursor.addServer("same", { command: "npx", args: ["-y", "pkg"] });
		vscode.addServer("same", { command: "npx", args: ["-y", "pkg"] });
		cursor.addServer("extra", { command: "uvx", args: ["extra"] });

		const outFile = path.join(tmpHome, "reports", "diff.md");
		diffCommand.run?.({
			args: {
				left: "cursor",
				right: "vscode",
				markdown: true,
				output: outFile,
				"summary-only": false,
				"only-changed": false,
				"exit-code": false,
				json: false,
			},
			rawArgs: [],
			cmd: diffCommand,
		} as never);
		const written = fs.readFileSync(outFile, "utf-8");
		assert.match(written, /## mcphub Client Diff Report/);
		assert.match(written, /\| `extra` \| only-left \| Only in `cursor` \|/);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevLocalAppData === undefined) Reflect.deleteProperty(process.env, "LOCALAPPDATA");
		else process.env.LOCALAPPDATA = prevLocalAppData;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("summarizeSyncReport, formatSyncMarkdown, and syncCommand support --markdown, -o/--output, and --summary-only", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	const sample: SyncReport = {
		from: "cursor",
		sourceServerCount: 2,
		dryRun: true,
		overwrite: false,
		prune: true,
		targets: [
			{
				client: "vscode",
				displayName: "VS|Code",
				synced: ["alpha|edge"],
				skipped: ["shared"],
				pruned: ["stale\nold"],
			},
			{
				client: "claude-desktop",
				displayName: "Claude Desktop",
				synced: [],
				skipped: ["alpha|edge", "shared"],
				pruned: [],
			},
		],
	};

	const summary = summarizeSyncReport(sample);
	assert.deepEqual(summary, {
		targetCount: 2,
		totalSynced: 1,
		totalSkipped: 3,
		totalPruned: 1,
		hasDrift: true,
	});

	const mdFull = formatSyncMarkdown(sample);
	assert.match(mdFull, /## mcphub Client Sync Report/);
	assert.match(mdFull, /- \*\*Source Client:\*\* `cursor` \(`2` server\(s\)\)/);
	assert.match(mdFull, /- \*\*Targets Checked:\*\* `2`/);
	assert.match(mdFull, /- \*\*Mode:\*\* `dry-run`/);
	assert.match(mdFull, /- \*\*Synced:\*\* `1`/);
	assert.match(mdFull, /- \*\*Skipped:\*\* `3`/);
	assert.match(mdFull, /- \*\*Pruned:\*\* `1`/);
	assert.match(mdFull, /- \*\*Drift Detected:\*\* `yes`/);
	assert.match(
		mdFull,
		/\| VS\\\|Code \(`vscode`\) \| 1 \| 1 \| 1 \| would sync: `alpha\\\|edge`; would prune: `stale old` \|/,
	);
	assert.match(mdFull, /\| Claude Desktop \(`claude-desktop`\) \| 0 \| 2 \| 0 \| in sync \|/);

	const mdSummaryOnly = formatSyncMarkdown(sample, { summaryOnly: true });
	assert.match(mdSummaryOnly, /## mcphub Client Sync Report/);
	assert.ok(!mdSummaryOnly.includes("| Target Client | Synced |"));

	const mdNoSource = formatSyncMarkdown({ ...sample, sourceServerCount: 0, targets: [] });
	assert.match(mdNoSource, /No configured servers found in `cursor`\./);

	const mdNoTargets = formatSyncMarkdown({ ...sample, targets: [] });
	assert.match(mdNoTargets, /No other detected AI clients to sync into\./);

	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-sync-md-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevLocalAppData = process.env.LOCALAPPDATA;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = tmpHome;
	process.env.LOCALAPPDATA = tmpHome;
	try {
		const cursor = getClientByType("cursor");
		const vscode = getClientByType("vscode");
		cursor.addServer("shared", { command: "npx", args: ["-y", "shared"] });
		cursor.addServer("new-mcp", { command: "uvx", args: ["new-mcp"] });
		vscode.addServer("shared", { command: "npx", args: ["-y", "shared"] });

		const outFile = path.join(tmpHome, "reports", "sync.md");
		await syncCommand.run?.({
			args: {
				from: "cursor",
				to: "vscode",
				"dry-run": true,
				overwrite: false,
				prune: false,
				json: false,
				markdown: true,
				output: outFile,
				"summary-only": false,
				"exit-code": false,
			},
			rawArgs: [],
			cmd: syncCommand,
		} as never);
		const written = fs.readFileSync(outFile, "utf-8");
		assert.match(written, /## mcphub Client Sync Report/);
		assert.match(written, /would sync: `new-mcp`/);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevLocalAppData === undefined) Reflect.deleteProperty(process.env, "LOCALAPPDATA");
		else process.env.LOCALAPPDATA = prevLocalAppData;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("v0.48.0 summarizeAuditReport, formatAuditMarkdown, and auditCommand support --markdown, -o/--output, and --summary-only", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	const sampleReport = {
		checkedClients: 2,
		detectedClients: 1,
		totalServers: 2,
		verifiedServers: 1,
		passedServers: 1,
		securityScore: 72,
		counts: { high: 1, medium: 0, low: 1 },
		clients: [
			{
				client: "cursor" as const,
				displayName: "Cursor|IDE",
				detected: true,
				servers: [
					{
						name: "custom|srv",
						transport: "stdio" as const,
						verifiedInRegistry: false,
						score: 55,
						highestSeverity: "high" as const,
						findings: [
							{
								code: "plaintext-secret-env" as const,
								severity: "high" as const,
								message: "Token\nexposed | env",
								remediation: "Use env var",
							},
							{
								code: "unverified-registry-entry" as const,
								severity: "low" as const,
								message: "Custom server",
								remediation: "Verify entry",
							},
						],
					},
					{
						name: "github",
						transport: "stdio" as const,
						verifiedInRegistry: true,
						score: 100,
						highestSeverity: "none" as const,
						findings: [],
					},
				],
			},
			{
				client: "vscode" as const,
				displayName: "VS Code",
				detected: false,
				servers: [],
			},
		],
	};

	assert.deepEqual(summarizeAuditReport(sampleReport), {
		checkedClients: 2,
		detectedClients: 1,
		totalServers: 2,
		verifiedServers: 1,
		passedServers: 1,
		securityScore: 72,
		totalFindings: 2,
		counts: { high: 1, medium: 0, low: 1 },
	});

	const mdFull = formatAuditMarkdown(sampleReport);
	assert.match(mdFull, /## mcphub Security Audit Report/);
	assert.match(mdFull, /- \*\*Security Score:\*\* `72\/100`/);
	assert.match(mdFull, /- \*\*Detected Clients:\*\* `1\/2`/);
	assert.match(mdFull, /- \*\*Servers Audited:\*\* `2` \(`1` verified, `1` clean\)/);
	assert.match(mdFull, /- \*\*Findings:\*\* `2` \(`1` high, `0` medium, `1` low\)/);
	assert.match(
		mdFull,
		/\| Cursor\\\|IDE \(`cursor`\) \| `custom\\\|srv` \| `stdio` \| `custom` \| `55\/100` \| \[HIGH\] plaintext-secret-env: Token exposed \\\| env; \[LOW\] unverified-registry-entry: Custom server \|/,
	);
	assert.match(
		mdFull,
		/\| Cursor\\\|IDE \(`cursor`\) \| `github` \| `stdio` \| `verified` \| `100\/100` \| — \|/,
	);

	const mdSummary = formatAuditMarkdown(sampleReport, { summaryOnly: true });
	assert.match(mdSummary, /## mcphub Security Audit Report/);
	assert.ok(!mdSummary.includes("| Client | Server |"));

	const mdEmpty = formatAuditMarkdown({
		checkedClients: 1,
		detectedClients: 0,
		totalServers: 0,
		verifiedServers: 0,
		passedServers: 0,
		securityScore: 100,
		counts: { high: 0, medium: 0, low: 0 },
		clients: [{ client: "cursor", displayName: "Cursor", detected: false, servers: [] }],
	});
	assert.match(mdEmpty, /No MCP servers configured in the selected clients\./);

	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-audit-md-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevLocalAppData = process.env.LOCALAPPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = tmpHome;
	process.env.LOCALAPPDATA = tmpHome;
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");
	try {
		const cursor = getClientByType("cursor");
		cursor.addServer("custom-unverified", { command: "npx", args: ["-y", "custom-pkg"] });

		const outFile = path.join(tmpHome, "reports", "audit.md");
		await auditCommand.run?.({
			args: {
				client: "cursor",
				detected: false,
				"only-findings": false,
				json: false,
				sarif: false,
				markdown: true,
				output: outFile,
				"summary-only": false,
			},
			rawArgs: [],
			cmd: auditCommand,
		} as never);
		const written = fs.readFileSync(outFile, "utf-8");
		assert.match(written, /## mcphub Security Audit Report/);
		assert.match(written, /`custom-unverified`/);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevLocalAppData === undefined) Reflect.deleteProperty(process.env, "LOCALAPPDATA");
		else process.env.LOCALAPPDATA = prevLocalAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("summarizeExportSnapshot, formatExportMarkdown, and exportCommand support --markdown, -o/--output, and --summary-only", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	const sampleSnapshot = {
		schemaVersion: 1 as const,
		exportedAt: "2026-12-01T00:00:00Z",
		serverCount: 3,
		clients: {
			cursor: {
				"srv|pipe": { command: "npx", args: ["-y", "pkg|one"] },
				remoteApi: { url: "https://mcp.example.com/sse" },
			},
			vscode: {
				"srv|pipe": { command: "npx", args: ["-y", "pkg|one"] },
			},
		},
	};

	const snapSummary = summarizeExportSnapshot(sampleSnapshot, "snapshot");
	assert.deepEqual(snapSummary, {
		format: "snapshot",
		clientCount: 2,
		serverCount: 3,
		uniqueServerCount: 2,
		stdioCount: 2,
		remoteCount: 1,
	});

	const portableSummary = summarizeExportSnapshot(sampleSnapshot, "mcp-servers");
	assert.deepEqual(portableSummary, {
		format: "mcp-servers",
		clientCount: 2,
		serverCount: 2,
		uniqueServerCount: 2,
		stdioCount: 1,
		remoteCount: 1,
	});

	const mdFull = formatExportMarkdown(sampleSnapshot, { format: "snapshot" });
	assert.match(mdFull, /## mcphub Export Report/);
	assert.match(mdFull, /- \*\*Format:\*\* `snapshot`/);
	assert.match(mdFull, /- \*\*Clients:\*\* `2`/);
	assert.match(mdFull, /- \*\*Servers Exported:\*\* `3` \(`2` unique\)/);
	assert.match(mdFull, /- \*\*Transports:\*\* `2` stdio, `1` remote/);
	assert.match(
		mdFull,
		/\| Cursor \(`cursor`\) \| `srv\\\|pipe` \| `stdio` \| `npx -y pkg\\\|one` \|/,
	);
	assert.match(
		mdFull,
		/\| Cursor \(`cursor`\) \| `remoteApi` \| `remote` \| `https:\/\/mcp\.example\.com\/sse` \|/,
	);

	const mdSummaryOnly = formatExportMarkdown(sampleSnapshot, { summaryOnly: true });
	assert.match(mdSummaryOnly, /## mcphub Export Report/);
	assert.ok(!mdSummaryOnly.includes("| Client | Server |"));

	const mdEmpty = formatExportMarkdown({
		schemaVersion: 1,
		exportedAt: "2026-12-01T00:00:00Z",
		serverCount: 0,
		clients: {},
	});
	assert.match(mdEmpty, /No MCP servers matched the export filter\./);

	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-export-md-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevLocalAppData = process.env.LOCALAPPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = tmpHome;
	process.env.LOCALAPPDATA = tmpHome;
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");
	try {
		const cursor = getClientByType("cursor");
		cursor.addServer("github", {
			command: "npx",
			args: ["-y", "@modelcontextprotocol/server-github@0.6.2"],
		});

		const outMd = path.join(tmpHome, "reports", "export.md");
		await exportCommand.run?.({
			args: {
				client: "cursor",
				format: "snapshot",
				output: outMd,
				json: false,
				markdown: true,
				"summary-only": false,
				"exit-code": false,
			},
			rawArgs: [],
			cmd: exportCommand,
		} as never);
		const writtenMd = fs.readFileSync(outMd, "utf-8");
		assert.match(writtenMd, /## mcphub Export Report/);
		assert.match(writtenMd, /`github`/);

		const outSummaryJson = path.join(tmpHome, "reports", "export-summary.json");
		await exportCommand.run?.({
			args: {
				client: "cursor",
				format: "mcp-servers",
				output: outSummaryJson,
				json: true,
				markdown: false,
				"summary-only": true,
				"exit-code": false,
			},
			rawArgs: [],
			cmd: exportCommand,
		} as never);
		const parsedSummary = JSON.parse(fs.readFileSync(outSummaryJson, "utf-8")) as {
			format: string;
			serverCount: number;
		};
		assert.equal(parsedSummary.format, "mcp-servers");
		assert.equal(parsedSummary.serverCount, 1);
	} finally {
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevLocalAppData === undefined) Reflect.deleteProperty(process.env, "LOCALAPPDATA");
		else process.env.LOCALAPPDATA = prevLocalAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("summarizeImportReport, formatImportMarkdown, and importCommand support --markdown, -o/--output, and --summary-only", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	assert.equal(importCommand.args.markdown?.type, "boolean");
	assert.equal(importCommand.args.output?.alias, "o");
	assert.equal(importCommand.args["summary-only"]?.type, "boolean");

	const sampleReport = {
		dryRun: true,
		overwrite: false,
		totalImported: 2,
		totalSkipped: 1,
		clients: [
			{
				client: "cursor" as const,
				displayName: "Cursor | Local",
				imported: ["github", "fetch|v2"],
				skipped: ["memory"],
			},
			{
				client: "vscode" as const,
				displayName: "VS Code",
				imported: [],
				skipped: [],
			},
		],
	};

	const summary = summarizeImportReport(sampleReport);
	assert.equal(summary.clientCount, 2);
	assert.equal(summary.changedClientCount, 1);
	assert.equal(summary.totalImported, 2);
	assert.equal(summary.totalSkipped, 1);
	assert.equal(summary.clients[0]?.importedCount, 2);

	const mdFull = formatImportMarkdown(sampleReport);
	assert.match(mdFull, /## mcphub Import Report/);
	assert.match(mdFull, /Cursor \\\| Local \(`cursor`\)/);
	assert.match(mdFull, /`fetch\\\|v2`/);

	const mdSummaryOnly = formatImportMarkdown(sampleReport, { summaryOnly: true });
	assert.match(mdSummaryOnly, /- \*\*Would Import:\*\* `2`/);
	assert.ok(!mdSummaryOnly.includes("| Client | Imported |"));

	const mdEmpty = formatImportMarkdown({
		dryRun: false,
		overwrite: true,
		totalImported: 0,
		totalSkipped: 0,
		clients: [],
	});
	assert.match(mdEmpty, /_No client entries matched the import filter\._/);

	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-import-md-"));
	const prevHome = process.env.HOME;
	const prevUserProfile = process.env.USERPROFILE;
	const prevAppData = process.env.APPDATA;
	const prevLocalAppData = process.env.LOCALAPPDATA;
	const prevXdg = process.env.XDG_CONFIG_HOME;
	const prevExitCode = process.exitCode;
	process.env.HOME = tmpHome;
	process.env.USERPROFILE = tmpHome;
	process.env.APPDATA = tmpHome;
	process.env.LOCALAPPDATA = tmpHome;
	process.env.XDG_CONFIG_HOME = path.join(tmpHome, ".config");
	try {
		const helperOut = writeImportOutputFile(
			path.join(tmpHome, "nested", "helper.txt"),
			"mcphub helper test",
		);
		assert.equal(fs.readFileSync(helperOut, "utf-8"), "mcphub helper test\n");

		const cursor = getClientByType("cursor");
		cursor.addServer("existing", { command: "npx", args: ["-y", "existing-mcp"] });

		const snapPath = path.join(tmpHome, "snapshot.json");
		fs.writeFileSync(
			snapPath,
			JSON.stringify({
				mcpServers: {
					github: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github@0.6.2"] },
				},
			}),
			"utf-8",
		);

		const outMd = path.join(tmpHome, "reports", "import.md");
		await importCommand.run?.({
			args: {
				file: snapPath,
				client: "cursor",
				overwrite: false,
				"dry-run": true,
				json: false,
				markdown: true,
				output: outMd,
				"summary-only": false,
				"exit-code": true,
			},
			rawArgs: [],
			cmd: importCommand,
		} as never);
		const writtenMd = fs.readFileSync(outMd, "utf-8");
		assert.match(writtenMd, /## mcphub Import Report/);
		assert.match(writtenMd, /`github`/);
		assert.equal(process.exitCode, 1);

		process.exitCode = prevExitCode;
		const outSummaryJson = path.join(tmpHome, "reports", "import-summary.json");
		await importCommand.run?.({
			args: {
				file: snapPath,
				client: "cursor",
				overwrite: false,
				"dry-run": true,
				json: true,
				markdown: false,
				output: outSummaryJson,
				"summary-only": true,
				"exit-code": false,
			},
			rawArgs: [],
			cmd: importCommand,
		} as never);
		const parsedSummary = JSON.parse(fs.readFileSync(outSummaryJson, "utf-8")) as {
			dryRun: boolean;
			totalImported: number;
			changedClientCount: number;
		};
		assert.equal(parsedSummary.dryRun, true);
		assert.equal(parsedSummary.totalImported, 1);
		assert.equal(parsedSummary.changedClientCount, 1);
	} finally {
		process.exitCode = prevExitCode;
		if (prevHome === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevHome;
		if (prevUserProfile === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevUserProfile;
		if (prevAppData === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevAppData;
		if (prevLocalAppData === undefined) Reflect.deleteProperty(process.env, "LOCALAPPDATA");
		else process.env.LOCALAPPDATA = prevLocalAppData;
		if (prevXdg === undefined) Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevXdg;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("summarizeServerList, formatListMarkdown, and listCommand support --markdown, -o/--output, and --summary-only", () => {
	assert.equal(APP_VERSION, "0.71.0");
	assert.equal(listCommand.args.markdown?.type, "boolean");
	assert.equal(listCommand.args.output?.alias, "o");
	assert.equal(listCommand.args["summary-only"]?.type, "boolean");

	const sampleServers = [
		{
			name: "github|enterprise",
			displayName: "GitHub",
			description: "Manage repos | PRs",
			category: "developer-tools",
			source: "npm",
			package: "@modelcontextprotocol/server-github",
			config: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"] },
			verified: true,
			tags: ["git"],
		},
		{
			name: "postgres",
			displayName: "PostgreSQL",
			description: "Query SQL databases",
			category: "database",
			source: "docker",
			package: "mcp/postgres",
			config: { command: "docker", env: { POSTGRES_URL: "postgres://..." } },
			verified: false,
			tags: ["sql"],
		},
	];

	const summary = summarizeServerList(sampleServers as never);
	assert.equal(summary.totalCount, 2);
	assert.equal(summary.verifiedCount, 1);
	assert.equal(summary.noEnvCount, 1);
	assert.equal(summary.categoryCount, 2);
	assert.deepEqual(summary.sources, { docker: 1, npm: 1 });

	const mdFull = formatListMarkdown(sampleServers as never);
	assert.match(mdFull, /## mcphub Registry Server List/);
	assert.match(mdFull, /`github\\\|enterprise`/);
	assert.match(mdFull, /Manage repos \\\| PRs/);

	const mdSummaryOnly = formatListMarkdown(sampleServers as never, { summaryOnly: true });
	assert.match(mdSummaryOnly, /- \*\*Servers:\*\* `2` \(`1` verified, `1` no-env\)/);
	assert.ok(!mdSummaryOnly.includes("| Server | Category |"));

	const mdEmpty = formatListMarkdown([]);
	assert.match(mdEmpty, /_No servers matched the specified filters\._/);

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-list-md-"));
	try {
		const helperOut = writeListOutputFile(
			path.join(tmpDir, "nested", "helper.txt"),
			"mcphub list helper",
		);
		assert.equal(fs.readFileSync(helperOut, "utf-8"), "mcphub list helper\n");

		const outMd = path.join(tmpDir, "reports", "servers.md");
		listCommand.run?.({
			args: {
				category: "database",
				verified: false,
				"no-env": false,
				json: false,
				markdown: true,
				output: outMd,
				"summary-only": false,
			},
			rawArgs: [],
			cmd: listCommand,
		} as never);
		const writtenMd = fs.readFileSync(outMd, "utf-8");
		assert.match(writtenMd, /## mcphub Registry Server List/);
		assert.match(writtenMd, /`postgres`/);

		const outSummaryJson = path.join(tmpDir, "reports", "list-summary.json");
		listCommand.run?.({
			args: {
				category: "database",
				verified: false,
				"no-env": false,
				json: true,
				markdown: false,
				output: outSummaryJson,
				"summary-only": true,
			},
			rawArgs: [],
			cmd: listCommand,
		} as never);
		const parsed = JSON.parse(fs.readFileSync(outSummaryJson, "utf-8")) as {
			totalCount: number;
			categoryCount: number;
		};
		assert.ok(parsed.totalCount >= 1);
		assert.equal(parsed.categoryCount, 1);
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("formatSearchMarkdown and searchCommand support --markdown, -o/--output, and --summary-only", () => {
	assert.equal(APP_VERSION, "0.71.0");
	assert.equal(searchCommand.args.markdown?.type, "boolean");
	assert.equal(searchCommand.args.output?.alias, "o");
	assert.equal(searchCommand.args["summary-only"]?.type, "boolean");

	const sampleServers = [
		{
			name: "github|enterprise",
			displayName: "GitHub",
			description: "Manage repos | PRs",
			category: "developer-tools",
			source: "npm",
			package: "@modelcontextprotocol/server-github",
			config: { command: "npx", args: ["-y", "@modelcontextprotocol/server-github"] },
			verified: true,
			tags: ["git"],
		},
		{
			name: "postgres",
			displayName: "PostgreSQL",
			description: "Query SQL databases",
			category: "database",
			source: "docker",
			package: "mcp/postgres",
			config: { command: "docker", env: { POSTGRES_URL: "postgres://..." } },
			verified: false,
			tags: ["sql"],
		},
	];

	const mdFull = formatSearchMarkdown("git|db", sampleServers as never);
	assert.match(mdFull, /## MCPHub Search Results: `git\\\|db`/);
	assert.match(mdFull, /- \*\*Matched:\*\* `2`/);
	assert.match(mdFull, /- \*\*Verified:\*\* `1`/);
	assert.match(mdFull, /- \*\*No Env Required:\*\* `1`/);
	assert.match(mdFull, /- \*\*Categories:\*\* `2`/);
	assert.match(mdFull, /\| Server \| Category \| Source \| Verified \| Env Vars \| Description \|/);
	assert.match(mdFull, /`github\\\|enterprise`/);

	const mdSummaryOnly = formatSearchMarkdown("git", sampleServers as never, { summaryOnly: true });
	assert.match(mdSummaryOnly, /- \*\*Matched:\*\* `2`/);
	assert.ok(!mdSummaryOnly.includes("| Server | Category |"));

	const mdEmpty = formatSearchMarkdown("missing", []);
	assert.match(mdEmpty, /No servers matched query\./);

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-search-md-"));
	const prevExitCode = process.exitCode;
	try {
		const outMd = path.join(tmpDir, "reports", "search.md");
		searchCommand.run?.({
			args: {
				query: "postgres",
				verified: false,
				"no-env": false,
				"exit-code": false,
				json: false,
				markdown: true,
				output: outMd,
				"summary-only": false,
			},
			rawArgs: [],
			cmd: searchCommand,
		} as never);
		const writtenMd = fs.readFileSync(outMd, "utf-8");
		assert.match(writtenMd, /## MCPHub Search Results: `postgres`/);
		assert.match(writtenMd, /`postgres`/);

		const outSummaryJson = path.join(tmpDir, "reports", "search-summary.json");
		searchCommand.run?.({
			args: {
				query: "postgres",
				verified: false,
				"no-env": false,
				"exit-code": false,
				json: true,
				markdown: false,
				output: outSummaryJson,
				"summary-only": true,
			},
			rawArgs: [],
			cmd: searchCommand,
		} as never);
		const parsed = JSON.parse(fs.readFileSync(outSummaryJson, "utf-8")) as {
			query: string;
			totalCount: number;
			categoryCount: number;
		};
		assert.equal(parsed.query, "postgres");
		assert.ok(parsed.totalCount >= 1);
		assert.ok(parsed.categoryCount >= 1);

		const emptyMdOut = path.join(tmpDir, "reports", "search-empty.md");
		searchCommand.run?.({
			args: {
				query: "zzznosuchserver999",
				verified: false,
				"no-env": false,
				"exit-code": true,
				json: false,
				markdown: true,
				output: emptyMdOut,
				"summary-only": false,
			},
			rawArgs: [],
			cmd: searchCommand,
		} as never);
		assert.equal(process.exitCode, 1);
		assert.match(fs.readFileSync(emptyMdOut, "utf-8"), /No servers matched query\./);
	} finally {
		process.exitCode = prevExitCode;
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("formatCategoriesMarkdown and categoriesCommand support --markdown, -o/--output, and --summary-only", () => {
	assert.equal(APP_VERSION, "0.71.0");
	assert.equal(categoriesCommand.args.markdown?.type, "boolean");
	assert.equal(categoriesCommand.args.output?.alias, "o");
	assert.equal(categoriesCommand.args["summary-only"]?.type, "boolean");

	const sampleCategories = [
		{
			category: "developer|tools",
			total: 6,
			verified: 4,
			servers: ["git", "github|enterprise", "docker", "sentry", "playwright", "linear"],
		},
		{
			category: "database",
			total: 2,
			verified: 1,
			servers: ["postgres", "sqlite"],
		},
	];

	const mdFull = formatCategoriesMarkdown(sampleCategories);
	assert.match(mdFull, /## MCPHub Registry Categories/);
	assert.match(mdFull, /- \*\*Categories:\*\* `2`/);
	assert.match(mdFull, /- \*\*Total Servers:\*\* `8`/);
	assert.match(mdFull, /- \*\*Verified Servers:\*\* `5`/);
	assert.match(mdFull, /\| Category \| Servers \| Verified \| Sample Servers \|/);
	assert.match(
		mdFull,
		/\| `developer\\\|tools` \| `6` \| `4` \| git, github\\\|enterprise, docker, sentry, playwright, … \|/,
	);

	const mdSummaryOnly = formatCategoriesMarkdown(sampleCategories, { summaryOnly: true });
	assert.match(mdSummaryOnly, /- \*\*Total Servers:\*\* `8`/);
	assert.ok(!mdSummaryOnly.includes("| Category | Servers |"));

	const mdEmpty = formatCategoriesMarkdown([]);
	assert.match(mdEmpty, /_No categories matched the specified filters\._/);

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-categories-md-"));
	try {
		const outMd = path.join(tmpDir, "reports", "categories.md");
		categoriesCommand.run?.({
			args: {
				verified: false,
				"no-env": false,
				json: false,
				markdown: true,
				output: outMd,
				"summary-only": false,
			},
			rawArgs: [],
			cmd: categoriesCommand,
		} as never);
		const writtenMd = fs.readFileSync(outMd, "utf-8");
		assert.match(writtenMd, /## MCPHub Registry Categories/);
		assert.match(writtenMd, /\| Category \| Servers \| Verified \| Sample Servers \|/);

		const outSummaryJson = path.join(tmpDir, "reports", "categories-summary.json");
		categoriesCommand.run?.({
			args: {
				verified: false,
				"no-env": false,
				json: true,
				markdown: false,
				output: outSummaryJson,
				"summary-only": true,
			},
			rawArgs: [],
			cmd: categoriesCommand,
		} as never);
		const parsed = JSON.parse(fs.readFileSync(outSummaryJson, "utf-8")) as {
			totalCategories: number;
			totalServers: number;
			totalVerified: number;
			categories?: unknown;
		};
		assert.ok(parsed.totalCategories >= 1);
		assert.ok(parsed.totalServers >= 1);
		assert.ok(parsed.totalVerified >= 1);
		assert.equal(parsed.categories, undefined);
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("bundle list exposes --markdown, -o/--output, --summary-only, and formats Markdown (v0.54.0)", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	const listSub = (bundleCommand.subCommands as Record<string, unknown>)?.list as {
		args?: Record<string, { alias?: string; type?: string }>;
		run?: (ctx: never) => Promise<void> | void;
	};
	assert.ok(listSub?.args?.markdown);
	assert.ok(listSub?.args?.output);
	assert.equal(listSub?.args?.output?.alias, "o");
	assert.ok(listSub?.args?.["summary-only"]);

	const sampleBundles = [
		{
			name: "web|ops",
			category: "developer|tools",
			description: "Build & ship | pipelines",
			servers: ["git", "github|enterprise"],
		},
		{
			name: "data-core",
			category: "data",
			description: "Query local and remote stores",
			servers: ["sqlite", "git"],
		},
	];

	const mdFull = formatBundleListMarkdown(sampleBundles);
	assert.match(mdFull, /## MCPHub Curated Bundles/);
	assert.match(mdFull, /- \*\*Bundles:\*\* `2`/);
	assert.match(mdFull, /- \*\*Total Server References:\*\* `4`/);
	assert.match(mdFull, /- \*\*Unique Servers:\*\* `3`/);
	assert.match(mdFull, /\| Bundle \| Category \| Servers \| Included Servers \| Description \|/);
	assert.match(
		mdFull,
		/\| `web\\\|ops` \| `developer\\\|tools` \| `2` \| git, github\\\|enterprise \| Build & ship \\\| pipelines \|/,
	);

	const mdSummaryOnly = formatBundleListMarkdown(sampleBundles, { summaryOnly: true });
	assert.match(mdSummaryOnly, /- \*\*Unique Servers:\*\* `3`/);
	assert.ok(!mdSummaryOnly.includes("| Bundle | Category |"));

	const mdEmpty = formatBundleListMarkdown([]);
	assert.match(mdEmpty, /_No bundles matched the specified filters\._/);

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-bundle-md-"));
	try {
		const outMd = path.join(tmpDir, "reports", "bundles.md");
		await listSub.run?.({
			args: {
				json: false,
				markdown: true,
				output: outMd,
				"summary-only": false,
			},
			rawArgs: [],
			cmd: listSub,
		} as never);
		const writtenMd = fs.readFileSync(outMd, "utf-8");
		assert.match(writtenMd, /## MCPHub Curated Bundles/);
		assert.match(
			writtenMd,
			/\| Bundle \| Category \| Servers \| Included Servers \| Description \|/,
		);

		const outSummaryJson = path.join(tmpDir, "reports", "bundles-summary.json");
		await listSub.run?.({
			args: {
				json: true,
				markdown: false,
				output: outSummaryJson,
				"summary-only": true,
			},
			rawArgs: [],
			cmd: listSub,
		} as never);
		const parsed = JSON.parse(fs.readFileSync(outSummaryJson, "utf-8")) as {
			total: number;
			totalServerRefs: number;
			uniqueServers: number;
			bundles?: unknown;
		};
		assert.ok(parsed.total >= 1);
		assert.ok(parsed.totalServerRefs >= 1);
		assert.ok(parsed.uniqueServers >= 1);
		assert.equal(parsed.bundles, undefined);
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("infoCommand supports --markdown, -o/--output, --summary-only, and lists phiguard/dicomguard (v0.56.0)", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	const args = infoCommand.args as Record<string, { alias?: string }>;
	assert.ok(args.markdown);
	assert.ok(args.output);
	assert.equal(args.output?.alias, "o");
	assert.ok(args["summary-only"]);

	const phi = findServer("phiguard");
	const dicom = findServer("dicomguard");
	assert.ok(phi);
	assert.ok(dicom);
	assert.equal(phi.verified, true);
	assert.equal(phi.category, "security");
	assert.equal(dicom.verified, true);
	assert.equal(dicom.category, "security");

	const mdFull = formatServerInfoMarkdown(phi, []);
	assert.match(mdFull, /## MCP Server: `phiguard`/);
	assert.match(mdFull, /"command": "npx"/);

	const mdSummary = formatServerInfoMarkdown(dicom, [], { summaryOnly: true });
	assert.match(mdSummary, /## MCP Server: `dicomguard`/);
	assert.ok(!mdSummary.includes("### `.mcp.json` Configuration"));
	assert.equal(summarizeServerInfo(dicom, []).category, "security");

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-info-md-"));
	try {
		const outMd = path.join(tmpDir, "reports", "phiguard.md");
		await infoCommand.run?.({
			args: {
				server: "phiguard",
				"mcp-config": false,
				"env-template": false,
				markdown: true,
				output: outMd,
				"summary-only": false,
				json: false,
			},
			rawArgs: [],
			cmd: infoCommand,
		} as never);
		const writtenMd = fs.readFileSync(outMd, "utf-8");
		assert.match(writtenMd, /## MCP Server: `phiguard`/);
		assert.match(writtenMd, /https:\/\/github\.com\/tranhoangtu-it\/phiguard/);

		const outJson = path.join(tmpDir, "reports", "dicomguard-summary.json");
		await infoCommand.run?.({
			args: {
				server: "dicomguard",
				"mcp-config": false,
				"env-template": false,
				markdown: false,
				output: outJson,
				"summary-only": true,
				json: true,
			},
			rawArgs: [],
			cmd: infoCommand,
		} as never);
		const parsed = JSON.parse(fs.readFileSync(outJson, "utf-8")) as {
			name: string;
			verified: boolean;
			config?: unknown;
		};
		assert.equal(parsed.name, "dicomguard");
		assert.equal(parsed.verified, true);
		assert.equal(parsed.config, undefined);
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("installCommand supports --markdown, -o/--output, --summary-only helpers for dry-run and live runs", () => {
	const args = installCommand.args as Record<string, { alias?: string; type?: string }>;
	assert.equal(args.markdown?.type, "boolean");
	assert.equal(args.output?.alias, "o");
	assert.equal(args["summary-only"]?.type, "boolean");

	const dryPayload = {
		dryRun: true as const,
		server: "phiguard",
		package: "phiguard",
		targetClients: [
			{
				clientType: "cursor" as const,
				displayName: "Cursor|Dev",
				detected: true,
				action: "create" as const,
			},
			{
				clientType: "vscode" as const,
				displayName: "VS Code",
				detected: true,
				action: "overwrite" as const,
			},
		],
		placeholderEnvVars: ["VAULT_SECRET"],
	};

	const drySummary = summarizeInstallOutcome(dryPayload);
	assert.deepEqual(drySummary, {
		server: "phiguard",
		package: "phiguard",
		dryRun: true,
		targetCount: 2,
		succeededCount: 0,
		failedCount: 0,
		createCount: 1,
		overwriteCount: 1,
		placeholderEnvCount: 1,
	});

	const dryMd = formatInstallMarkdown(dryPayload);
	assert.match(dryMd, /## mcphub Install Plan \(Dry Run\)/);
	assert.match(dryMd, /Cursor\\\|Dev/);
	assert.match(dryMd, /`VAULT_SECRET`/);

	const livePayload = {
		dryRun: false as const,
		server: "dicomguard",
		package: "dicomguard",
		results: [
			{ client: "claude-code" as const, displayName: "Claude Code", success: true },
			{
				client: "zed" as const,
				displayName: "Zed",
				success: false,
				error: "permission|denied\nretry",
			},
		],
	};
	const liveSummary = summarizeInstallOutcome(livePayload);
	assert.equal(liveSummary.succeededCount, 1);
	assert.equal(liveSummary.failedCount, 1);
	const liveMd = formatInstallMarkdown(livePayload);
	assert.match(liveMd, /## mcphub Install Report/);
	assert.match(liveMd, /permission\\\|denied retry/);

	const liveSummaryMd = formatInstallMarkdown(livePayload, { summaryOnly: true });
	assert.ok(!liveSummaryMd.includes("| Client | Type |"));

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-install-md-"));
	try {
		const outPath = path.join(tmpDir, "nested", "install.md");
		const written = writeInstallOutputFile(outPath, dryMd);
		assert.ok(fs.existsSync(written));
		assert.match(fs.readFileSync(written, "utf-8"), /## mcphub Install Plan/);
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("uninstallCommand supports --markdown, -o/--output, --summary-only helpers for dry-run and live runs", () => {
	assert.equal(APP_VERSION, "0.71.0");
	const args = uninstallCommand.args as Record<string, { alias?: string; type?: string }>;
	assert.equal(args.markdown?.type, "boolean");
	assert.equal(args.output?.alias, "o");
	assert.equal(args["summary-only"]?.type, "boolean");

	const dryPayload = {
		dryRun: true as const,
		server: "phiguard",
		targets: [
			{
				clientType: "cursor" as const,
				displayName: "Cursor|Dev",
				detected: true,
				action: "remove" as const,
			},
			{
				clientType: "vscode" as const,
				displayName: "VS Code",
				detected: true,
				action: "not_configured" as const,
			},
		],
	};

	const drySummary = summarizeUninstallOutcome(dryPayload);
	assert.deepEqual(drySummary, {
		server: "phiguard",
		dryRun: true,
		targetCount: 2,
		removedCount: 1,
		notInstalledCount: 1,
		failedCount: 0,
	});

	const dryMd = formatUninstallMarkdown(dryPayload);
	assert.match(dryMd, /## mcphub Uninstall Plan \(Dry Run\)/);
	assert.match(dryMd, /Cursor\\\|Dev/);
	assert.match(dryMd, /\| `cursor` \| `remove` \| detected \|/);

	const livePayload = {
		dryRun: false as const,
		server: "dicomguard",
		results: [
			{ client: "claude-code" as const, displayName: "Claude Code", removed: true },
			{ client: "cursor" as const, displayName: "Cursor", removed: false },
			{
				client: "zed" as const,
				displayName: "Zed",
				removed: false,
				error: "permission|denied\nretry",
			},
		],
	};
	const liveSummary = summarizeUninstallOutcome(livePayload);
	assert.deepEqual(liveSummary, {
		server: "dicomguard",
		dryRun: false,
		targetCount: 3,
		removedCount: 1,
		notInstalledCount: 1,
		failedCount: 1,
	});

	const liveMd = formatUninstallMarkdown(livePayload);
	assert.match(liveMd, /## mcphub Uninstall Report/);
	assert.match(liveMd, /permission\\\|denied retry/);

	const liveSummaryMd = formatUninstallMarkdown(livePayload, { summaryOnly: true });
	assert.ok(!liveSummaryMd.includes("| Client | Type |"));

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-uninstall-md-"));
	try {
		const outPath = path.join(tmpDir, "nested", "uninstall.md");
		const written = writeUninstallOutputFile(outPath, dryMd);
		assert.ok(fs.existsSync(written));
		assert.match(fs.readFileSync(written, "utf-8"), /## mcphub Uninstall Plan/);
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("bundle install subcommand supports --markdown, -o/--output, --summary-only helpers for dry-run and live runs", () => {
	assert.equal(APP_VERSION, "0.71.0");
	const subCommands = bundleCommand.subCommands as Record<
		string,
		{ args?: Record<string, { alias?: string; type?: string }> }
	>;
	const installArgs = subCommands.install?.args ?? {};
	assert.equal(installArgs.markdown?.type, "boolean");
	assert.equal(installArgs.output?.alias, "o");
	assert.equal(installArgs["summary-only"]?.type, "boolean");

	const dryPayload = {
		dryRun: true as const,
		bundle: "web-developer",
		servers: [
			{
				name: "phiguard",
				found: true,
				targetClients: [
					{ clientType: "cursor" as const, displayName: "Cursor", action: "create" as const },
				],
			},
			{
				name: "missing|server",
				found: false,
				error: "Not found\nin registry",
			},
		],
	};

	const drySummary = summarizeBundleInstall(dryPayload);
	assert.deepEqual(drySummary, {
		bundle: "web-developer",
		dryRun: true,
		serverCount: 2,
		readyOrInstalledCount: 1,
		missingOrFailedCount: 1,
	});

	const dryMd = formatBundleInstallMarkdown(dryPayload);
	assert.match(dryMd, /## mcphub Bundle Install Plan \(Dry Run\): `web-developer`/);
	assert.match(dryMd, /missing\\\|server/);
	assert.match(dryMd, /Not found in registry/);

	const drySummaryMd = formatBundleInstallMarkdown(dryPayload, { summaryOnly: true });
	assert.ok(!drySummaryMd.includes("| Server | Status |"));

	const livePayload = {
		dryRun: false as const,
		bundle: "security-stack",
		passed: 1,
		failed: 1,
		results: [
			{ name: "phiguard", ok: true },
			{ name: "dicomguard", ok: false, error: "permission|denied\nretry" },
		],
	};

	const liveSummary = summarizeBundleInstall(livePayload);
	assert.deepEqual(liveSummary, {
		bundle: "security-stack",
		dryRun: false,
		serverCount: 2,
		readyOrInstalledCount: 1,
		missingOrFailedCount: 1,
	});

	const liveMd = formatBundleInstallMarkdown(livePayload);
	assert.match(liveMd, /## mcphub Bundle Install Report: `security-stack`/);
	assert.match(liveMd, /permission\\\|denied retry/);

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-bundle-install-md-"));
	try {
		const outPath = path.join(tmpDir, "nested", "bundle-plan.md");
		const written = writeBundleReportOutput(outPath, dryMd);
		assert.ok(fs.existsSync(written));
		assert.match(fs.readFileSync(written, "utf-8"), /## mcphub Bundle Install Plan/);
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("v0.59.0 bundle show Markdown/summary formatting and CLI flags", async () => {
	const { formatBundleShowMarkdown, summarizeBundleShow, writeBundleReportOutput, bundleCommand } =
		await import("../src/commands/bundle-command.js");
	const subCommands = (await (bundleCommand.subCommands as unknown)) as Record<
		string,
		{ args?: Record<string, { alias?: string; type?: string }> }
	>;
	const showArgs = subCommands.show?.args ?? {};
	assert.equal(showArgs.markdown?.type, "boolean");
	assert.equal(showArgs.output?.alias, "o");
	assert.equal(showArgs["summary-only"]?.type, "boolean");

	const fakeBundle = {
		name: "clinical-guard",
		description: "Healthcare & secret hygiene bundle",
		servers: ["phiguard", "missing|pkg"],
	};
	const fakeServers = [
		{
			name: "phiguard",
			package: "phiguard",
			source: "npm" as const,
			description: "PHI guardrail | HIPAA & ODM",
			category: "security",
			tags: ["hipaa"],
			verified: true,
			config: { command: "npx", args: ["-y", "phiguard", "mcp"], env: { VAULT_KEY: "demo" } },
		},
	];

	const summary = summarizeBundleShow(fakeBundle, fakeServers);
	assert.deepEqual(summary, {
		bundle: "clinical-guard",
		resolvedCount: 1,
		unresolvedCount: 1,
		requiredEnvCount: 1,
	});

	const md = formatBundleShowMarkdown(fakeBundle, fakeServers);
	assert.match(md, /## mcphub Bundle: `clinical-guard`/);
	assert.match(md, /PHI guardrail \\\| HIPAA & ODM/);
	assert.match(md, /Missing Registry Entries:\*\* `missing\\\|pkg`/);

	const summaryMd = formatBundleShowMarkdown(fakeBundle, fakeServers, { summaryOnly: true });
	assert.ok(!summaryMd.includes("| Server | Verified |"));
	assert.match(summaryMd, /Resolved Servers:\*\* 1/);

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-bundle-show-md-"));
	try {
		const outPath = path.join(tmpDir, "nested", "bundle-show.md");
		const written = writeBundleReportOutput(outPath, md);
		assert.ok(fs.existsSync(written));
		assert.match(fs.readFileSync(written, "utf-8"), /## mcphub Bundle: `clinical-guard`/);
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("v0.60.0 bundle export --markdown, --summary-only, CLI flags & updated clinical server cards", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	const {
		formatBundleExportMarkdown,
		summarizeBundleExport,
		writeBundleReportOutput,
		bundleCommand,
	} = await import("../src/commands/bundle-command.js");
	const subCommands = (await (bundleCommand.subCommands as unknown)) as Record<
		string,
		{ args?: Record<string, { alias?: string; type?: string }> }
	>;
	const exportArgs = subCommands.export?.args ?? {};
	assert.equal(exportArgs.markdown?.type, "boolean");
	assert.equal(exportArgs["summary-only"]?.type, "boolean");
	assert.equal(exportArgs.output?.alias, "o");

	const fakeExport = {
		bundle: "clinical-ops",
		description: "Clinical compliance | PHI & Imaging",
		mcpServers: {
			phiguard: { command: "npx", args: ["-y", "phiguard", "mcp"], env: { PHI_SECRET: "demo" } },
			dicomguard: { command: "npx", args: ["-y", "dicomguard", "mcp"] },
		},
		unresolvedServers: ["legacy|tool"],
	};

	const summary = summarizeBundleExport(fakeExport);
	assert.deepEqual(summary, {
		bundle: "clinical-ops",
		description: "Clinical compliance | PHI & Imaging",
		resolvedCount: 2,
		unresolvedCount: 1,
		resolvedServers: ["phiguard", "dicomguard"],
		unresolvedServers: ["legacy|tool"],
		envVarCount: 1,
	});

	const mdFull = formatBundleExportMarkdown(fakeExport);
	assert.match(mdFull, /## mcphub Bundle Export: `clinical-ops`/);
	assert.match(mdFull, /\| `phiguard` \| `npx` \| `-y phiguard mcp` \| `PHI_SECRET` \|/);
	assert.match(mdFull, /Unresolved Servers:\*\* `legacy\\\|tool`/);

	const mdSummary = formatBundleExportMarkdown(fakeExport, { summaryOnly: true });
	assert.ok(!mdSummary.includes("| Server | Transport/Command |"));
	assert.match(mdSummary, /Resolved Servers:\*\* 2/);

	const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-bundle-export-md-"));
	try {
		const outPath = path.join(tmpDir, "reports", "bundle-export.md");
		const written = writeBundleReportOutput(outPath, mdFull);
		assert.ok(fs.existsSync(written));
		assert.match(fs.readFileSync(written, "utf-8"), /## mcphub Bundle Export: `clinical-ops`/);

		const cliDist = path.resolve(process.cwd(), "dist", "index.cjs");
		if (fs.existsSync(cliDist)) {
			const { spawnSync } = await import("node:child_process");
			const cliOut = path.join(tmpDir, "cli-export.md");
			const resMd = spawnSync(
				process.execPath,
				[cliDist, "bundle", "export", "security", "--markdown", "-o", cliOut],
				{ encoding: "utf-8" },
			);
			assert.equal(resMd.status, 0);
			assert.match(fs.readFileSync(cliOut, "utf-8"), /## mcphub Bundle Export: `security`/);

			const resConflict = spawnSync(
				process.execPath,
				[cliDist, "bundle", "export", "security", "--json", "--markdown"],
				{ encoding: "utf-8" },
			);
			assert.equal(resConflict.status, 1);
		}
	} finally {
		fs.rmSync(tmpDir, { recursive: true, force: true });
	}
});

test("v0.61.0 stats command, Markdown/JSON summary, client & category filters, and clinical registry updates", async () => {
	assert.equal(APP_VERSION, "0.71.0");

	const statsArgs = statsCommand.args as Record<string, { alias?: string; type?: string }>;
	assert.equal(statsArgs.category?.alias, "c");
	assert.equal(statsArgs.client?.type, "string");
	assert.equal(statsArgs.json?.type, "boolean");
	assert.equal(statsArgs.markdown?.type, "boolean");
	assert.equal(statsArgs.output?.alias, "o");
	assert.equal(statsArgs["summary-only"]?.type, "boolean");

	const fakeServers = [
		{
			name: "phiguard",
			package: "phiguard",
			source: "npm",
			description: "PHI de-identification MCP server",
			category: "security",
			tags: ["hipaa"],
			author: "tranhoangtu-it",
			verified: true,
			config: { command: "npx", args: ["-y", "phiguard", "mcp"] },
		},
		{
			name: "postgres|ro",
			package: "@modelcontextprotocol/server-postgres",
			source: "npm",
			description: "Postgres reader",
			category: "database|sql",
			tags: ["sql"],
			author: "anthropic",
			verified: false,
			config: {
				command: "npx",
				args: ["-y", "@modelcontextprotocol/server-postgres"],
				env: { DATABASE_URL: "<your-db>" },
			},
		},
		{
			name: "fhir-fetch",
			package: "fhir-fetch",
			source: "pypi",
			description: "Clinical FHIR fetch tool",
			category: "security",
			tags: ["fhir"],
			author: "tranhoangtu-it",
			verified: true,
			config: { command: "uvx", args: ["fhir-fetch"] },
		},
	];
	const fakeBundles = [
		{
			name: "clinical-guard",
			description: "Clinical security servers",
			servers: ["phiguard", "fhir-fetch"],
		},
		{
			name: "data-only",
			description: "SQL bundle",
			servers: ["postgres|ro"],
		},
	];

	const tmpHome = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-stats-test-"));
	const prevEnv = {
		HOME: process.env.HOME,
		USERPROFILE: process.env.USERPROFILE,
		APPDATA: process.env.APPDATA,
		XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
	};
	try {
		const appData = path.join(tmpHome, "AppData");
		const cursorCfgPath = path.join(
			appData,
			"Cursor",
			"User",
			"globalStorage",
			"cursor.mcp",
			"mcp.json",
		);
		fs.mkdirSync(path.dirname(cursorCfgPath), { recursive: true });
		fs.writeFileSync(
			cursorCfgPath,
			JSON.stringify({
				mcpServers: {
					phiguard: { command: "npx", args: ["-y", "phiguard", "mcp"] },
					"custom-local": { command: "node", args: ["local.js"] },
				},
			}),
			"utf-8",
		);

		process.env.HOME = tmpHome;
		process.env.USERPROFILE = tmpHome;
		process.env.APPDATA = appData;
		process.env.XDG_CONFIG_HOME = appData;

		const fullReport = computeHubStats({
			servers: fakeServers,
			bundles: fakeBundles,
			clients: ["cursor", "claude-code"],
		});
		assert.equal(fullReport.summary.version, "0.71.0");
		assert.equal(fullReport.summary.totalServers, 3);
		assert.equal(fullReport.summary.verifiedServers, 2);
		assert.equal(fullReport.summary.verifiedPct, 66.7);
		assert.equal(fullReport.summary.noEnvServers, 2);
		assert.equal(fullReport.summary.noEnvPct, 66.7);
		assert.equal(fullReport.summary.categoryCount, 2);
		assert.equal(fullReport.summary.bundleCount, 2);
		assert.equal(fullReport.summary.sourceCount, 2);
		assert.equal(fullReport.summary.detectedClientCount, 1);
		assert.equal(fullReport.summary.configuredServerInstances, 2);
		assert.deepEqual(fullReport.sources, { npm: 2, pypi: 1 });
		assert.deepEqual(fullReport.categories[0], {
			category: "security",
			total: 2,
			verified: 2,
			noEnv: 2,
		});
		assert.equal(fullReport.clients[0]?.client, "cursor");
		assert.equal(fullReport.clients[0]?.detected, true);
		assert.equal(fullReport.clients[0]?.configuredServers, 2);
		assert.equal(fullReport.clients[0]?.registryMatchedServers, 1);
		assert.equal(fullReport.clients[1]?.detected, false);

		const secOnly = computeHubStats({
			category: "security",
			servers: fakeServers,
			bundles: fakeBundles,
			clients: ["cursor"],
		});
		assert.equal(secOnly.summary.totalServers, 2);
		assert.equal(secOnly.summary.bundleCount, 1);
		assert.equal(secOnly.bundles[0]?.name, "clinical-guard");

		const fullMd = formatStatsMarkdown(fullReport);
		assert.match(fullMd, /## MCPHub Registry & Client Stats/);
		assert.match(fullMd, /### Categories/);
		assert.match(fullMd, /`database\\\|sql`/);
		assert.match(fullMd, /### Sources/);
		assert.match(fullMd, /### AI Clients/);

		const summaryMd = formatStatsMarkdown(fullReport, { summaryOnly: true });
		assert.match(summaryMd, /- \*\*Total Servers:\*\* `3`/);
		assert.ok(!summaryMd.includes("### Categories"));
		assert.ok(!summaryMd.includes("### AI Clients"));

		const phiCard = findServer("phiguard");
		const dicomCard = findServer("dicomguard");
		assert.ok(phiCard);
		assert.ok(dicomCard);
		assert.match(phiCard.description, /Beacon v2/);
		assert.match(phiCard.description, /FHIR R4\/R5/);
		assert.match(dicomCard.description, /GIfTI/);
		assert.match(dicomCard.description, /EDF\+/);

		const cliDist = path.resolve("cli/dist/index.cjs");
		if (fs.existsSync(cliDist)) {
			const { spawnSync } = await import("node:child_process");
			const outMdPath = path.join(tmpHome, "reports", "hub-stats.md");
			const resJson = spawnSync(
				process.execPath,
				[cliDist, "stats", "--json", "--summary-only", "--client", "cursor"],
				{ encoding: "utf-8" },
			);
			assert.equal(resJson.status, 0);
			const parsed = JSON.parse(resJson.stdout) as { version: string; totalServers: number };
			assert.equal(parsed.version, "0.71.0");
			assert.ok(parsed.totalServers > 0);

			const resMd = spawnSync(
				process.execPath,
				[cliDist, "stats", "--markdown", "-o", outMdPath, "--client", "cursor"],
				{ encoding: "utf-8" },
			);
			assert.equal(resMd.status, 0);
			assert.ok(fs.existsSync(outMdPath));
			assert.match(fs.readFileSync(outMdPath, "utf-8"), /## MCPHub Registry & Client Stats/);

			const resConflict = spawnSync(process.execPath, [cliDist, "stats", "--json", "--markdown"], {
				encoding: "utf-8",
			});
			assert.equal(resConflict.status, 1);

			const resBadClient = spawnSync(
				process.execPath,
				[cliDist, "stats", "--client", "nonexistent-client", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resBadClient.status, 1);
		}
	} finally {
		if (prevEnv.HOME === undefined) Reflect.deleteProperty(process.env, "HOME");
		else process.env.HOME = prevEnv.HOME;
		if (prevEnv.USERPROFILE === undefined) Reflect.deleteProperty(process.env, "USERPROFILE");
		else process.env.USERPROFILE = prevEnv.USERPROFILE;
		if (prevEnv.APPDATA === undefined) Reflect.deleteProperty(process.env, "APPDATA");
		else process.env.APPDATA = prevEnv.APPDATA;
		if (prevEnv.XDG_CONFIG_HOME === undefined)
			Reflect.deleteProperty(process.env, "XDG_CONFIG_HOME");
		else process.env.XDG_CONFIG_HOME = prevEnv.XDG_CONFIG_HOME;
		fs.rmSync(tmpHome, { recursive: true, force: true });
	}
});

test("v0.62.0 tags command, tag aggregation/sorting/Markdown reports, and healthcare registry updates", async () => {
	assert.equal(APP_VERSION, "0.71.0");

	const tagsArgs = tagsCommand.args as Record<string, { alias?: string; type?: string }>;
	assert.equal(tagsArgs.search?.alias, "q");
	assert.equal(tagsArgs.category?.alias, "c");
	assert.equal(tagsArgs.limit?.alias, "n");
	assert.equal(tagsArgs.output?.alias, "o");
	assert.equal(tagsArgs["min-count"]?.type, "string");
	assert.equal(tagsArgs["summary-only"]?.type, "boolean");

	assert.equal(parseTagSort(undefined), "count");
	assert.equal(parseTagSort("stars"), "stars");
	assert.throws(() => parseTagSort("invalid-field"), /Invalid --sort value/);

	const fakeServers = [
		{
			name: "phiguard",
			package: "phiguard",
			source: "npm",
			description: "PHI de-identification server",
			category: "security",
			tags: ["hipaa", "healthcare", "phi", "HIPAA"],
			author: "tranhoangtu-it",
			verified: true,
			stars: 12,
			config: { command: "npx", args: ["-y", "phiguard", "mcp"] },
		},
		{
			name: "dicomguard",
			package: "dicomguard",
			source: "npm",
			description: "DICOM/DICOMDIR de-identifier",
			category: "security",
			tags: ["dicom", "dicomdir", "hipaa", "radiology"],
			author: "tranhoangtu-it",
			verified: true,
			stars: 15,
			config: { command: "npx", args: ["-y", "dicomguard", "mcp"] },
		},
		{
			name: "postgres|prod",
			package: "@modelcontextprotocol/server-postgres",
			source: "npm",
			description: "Postgres server",
			category: "database|sql",
			tags: ["sql", "postgres"],
			author: "anthropic",
			verified: false,
			stars: 4,
			config: { command: "npx", args: ["-y", "@modelcontextprotocol/server-postgres"] },
		},
	];

	const summarized = summarizeTags(fakeServers);
	const hipaa = summarized.find((t) => t.tag === "hipaa");
	assert.ok(hipaa);
	assert.equal(hipaa.total, 2);
	assert.equal(hipaa.verified, 2);
	assert.equal(hipaa.stars, 27);
	assert.deepEqual(hipaa.categories, ["security"]);
	assert.deepEqual(hipaa.servers, ["dicomguard", "phiguard"]);

	const sortedByStars = filterAndSortTags(summarized, {
		category: "security",
		excludeTag: "radiology",
		sort: "stars",
		order: "desc",
		limit: 3,
	});
	assert.equal(sortedByStars[0]?.tag, "hipaa");
	assert.ok(sortedByStars.every((t) => t.tag !== "radiology"));

	const minTwo = filterAndSortTags(summarized, { minCount: 2, sort: "count" });
	assert.deepEqual(
		minTwo.map((t) => t.tag),
		["hipaa"],
	);

	const mdFull = formatTagsMarkdown(summarized);
	assert.match(mdFull, /## MCPHub Registry Tags/);
	assert.match(mdFull, /\| database\\\|sql \| postgres\\\|prod \|/);
	const mdEmpty = formatTagsMarkdown([]);
	assert.match(mdEmpty, /_No tags matched the specified filters\._/);
	const mdSummary = formatTagsMarkdown(summarized, { summaryOnly: true });
	assert.match(mdSummary, /- \*\*Tags:\*\* `\d+`/);
	assert.ok(!mdSummary.includes("| Tag |"));

	const phiCard = findServer("phiguard");
	const dicomCard = findServer("dicomguard");
	assert.ok(phiCard);
	assert.ok(dicomCard);
	assert.match(phiCard.description, /HL7v2/);
	assert.ok(phiCard.tags.includes("hl7v2"));
	assert.match(dicomCard.description, /DICOMDIR/);
	assert.match(dicomCard.description, /\d+-tool/);
	assert.ok(dicomCard.tags.includes("dicomdir"));

	const cliDist = path.resolve("cli/dist/index.cjs");
	if (fs.existsSync(cliDist)) {
		const { spawnSync } = await import("node:child_process");
		const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-tags-cli-"));
		try {
			const outMd = path.join(tmpOut, "reports", "tags.md");
			const resJson = spawnSync(
				process.execPath,
				[cliDist, "tags", "-c", "security", "--min-count", "2", "--sort", "count", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resJson.status, 0);
			const parsed = JSON.parse(resJson.stdout) as {
				totalTags: number;
				tags: Array<{ tag: string; total: number }>;
			};
			assert.ok(parsed.totalTags >= 1);
			assert.ok(parsed.tags.every((t) => t.total >= 2));

			const resSummary = spawnSync(
				process.execPath,
				[cliDist, "tags", "--summary-only", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resSummary.status, 0);
			const sumParsed = JSON.parse(resSummary.stdout) as {
				totalTags: number;
				tags?: unknown;
			};
			assert.ok(sumParsed.totalTags > 0);
			assert.equal(sumParsed.tags, undefined);

			const resMd = spawnSync(
				process.execPath,
				[cliDist, "tags", "--markdown", "-n", "5", "-o", outMd],
				{ encoding: "utf-8" },
			);
			assert.equal(resMd.status, 0);
			assert.ok(fs.existsSync(outMd));
			assert.match(fs.readFileSync(outMd, "utf-8"), /## MCPHub Registry Tags/);

			const resConflict = spawnSync(process.execPath, [cliDist, "tags", "--json", "--markdown"], {
				encoding: "utf-8",
			});
			assert.equal(resConflict.status, 1);

			const resBadSort = spawnSync(
				process.execPath,
				[cliDist, "tags", "--sort", "bogus", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resBadSort.status, 1);
		} finally {
			fs.rmSync(tmpOut, { recursive: true, force: true });
		}
	}
});

test("v0.63.0 clients command, client compatibility aggregation, and refreshed healthcare cards", async () => {
	assert.equal(APP_VERSION, "0.71.0");

	const clientsArgs = clientsCommand.args as Record<string, { alias?: string; type?: string }>;
	assert.equal(clientsArgs.search?.alias, "q");
	assert.equal(clientsArgs.category?.alias, "c");
	assert.equal(clientsArgs.limit?.alias, "n");
	assert.equal(clientsArgs.output?.alias, "o");
	assert.equal(clientsArgs.installed?.type, "boolean");
	assert.equal(clientsArgs["summary-only"]?.type, "boolean");

	assert.equal(parseClientSort(undefined), "count");
	assert.equal(parseClientSort("configured"), "configured");
	assert.throws(() => parseClientSort("unknown-sort"), /Invalid --sort value/);

	const fakeServers = [
		{
			name: "phiguard",
			package: "phiguard",
			source: "npm",
			description: "PHI de-identifier",
			category: "security",
			tags: ["hipaa", "vcf"],
			author: "tranhoangtu-it",
			verified: true,
			stars: 20,
			config: { command: "npx", args: ["-y", "phiguard", "mcp"] },
		},
		{
			name: "remote|hub",
			package: "remote-hub",
			source: "http",
			description: "Hosted server",
			category: "web",
			tags: ["http"],
			author: "test",
			verified: false,
			stars: 5,
			config: { type: "http" as const, url: "https://example.com/mcp" },
		},
	];

	const fakeHandlers = [
		{
			type: "cursor" as const,
			displayName: "Cursor",
			isInstalled: () => true,
			addServer: () => {},
			removeServer: () => {},
			listServers: () => ({ phiguard: { command: "npx", args: ["-y", "phiguard", "mcp"] } }),
		},
		{
			type: "zed" as const,
			displayName: "Zed|Editor",
			isInstalled: () => false,
			addServer: () => {},
			removeServer: () => {},
			listServers: () => ({}),
		},
	];

	const summarized = summarizeSupportedClients(fakeServers, fakeHandlers);
	assert.equal(summarized.length, 2);
	const cursorEntry = summarized.find((c) => c.client === "cursor");
	assert.ok(cursorEntry);
	assert.equal(cursorEntry.installed, true);
	assert.equal(cursorEntry.configuredCount, 1);
	assert.deepEqual(cursorEntry.configuredServers, ["phiguard"]);
	assert.equal(cursorEntry.compatibleCount, 2);
	assert.equal(cursorEntry.verifiedCount, 1);

	const installedOnly = filterAndSortClients(summarized, {
		onlyInstalled: true,
		sort: "configured",
	});
	assert.deepEqual(
		installedOnly.map((c) => c.client),
		["cursor"],
	);

	const excluded = filterAndSortClients(summarized, {
		excludeClient: "zed",
		query: "cursor",
	});
	assert.deepEqual(
		excluded.map((c) => c.client),
		["cursor"],
	);

	const mdFull = formatClientsMarkdown(summarized);
	assert.match(mdFull, /## MCPHub Supported AI Clients/);
	assert.match(mdFull, /Zed\\\|Editor/);
	const mdSummary = formatClientsMarkdown(summarized, { summaryOnly: true });
	assert.match(mdSummary, /- \*\*Supported Clients:\*\* `2`/);
	assert.ok(!mdSummary.includes("| Client |"));
	const mdEmpty = formatClientsMarkdown([]);
	assert.match(mdEmpty, /_No AI clients matched the specified filters\._/);

	const phiCard = findServer("phiguard");
	const dicomCard = findServer("dicomguard");
	assert.ok(phiCard);
	assert.ok(dicomCard);
	assert.match(phiCard.description, /VCF\/PED\/SAM/);
	assert.match(phiCard.description, /MAF/);
	assert.ok(phiCard.tags.includes("sam"));
	assert.match(dicomCard.description, /Analyze 7\.5/);
	assert.match(dicomCard.description, /33-tool/);
	assert.match(dicomCard.description, /MRtrix3/);
	assert.ok(dicomCard.tags.includes("interfile"));

	const cliDist = path.resolve("cli/dist/index.cjs");
	if (fs.existsSync(cliDist)) {
		const { spawnSync } = await import("node:child_process");
		const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-clients-cli-"));
		try {
			const outMd = path.join(tmpOut, "reports", "clients.md");
			const resJson = spawnSync(
				process.execPath,
				[cliDist, "clients", "-c", "security", "--sort", "configured", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resJson.status, 0);
			const parsed = JSON.parse(resJson.stdout) as {
				totalClients: number;
				clients: Array<{ client: string; compatibleCount: number }>;
			};
			assert.equal(parsed.totalClients, 10);
			assert.ok(parsed.clients.every((c) => c.compatibleCount >= 1));

			const resSummary = spawnSync(
				process.execPath,
				[cliDist, "clients", "--summary-only", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resSummary.status, 0);
			const sumParsed = JSON.parse(resSummary.stdout) as {
				totalClients: number;
				clients?: unknown;
			};
			assert.equal(sumParsed.totalClients, 10);
			assert.equal(sumParsed.clients, undefined);

			const resMd = spawnSync(
				process.execPath,
				[cliDist, "clients", "--markdown", "-n", "4", "-o", outMd],
				{ encoding: "utf-8" },
			);
			assert.equal(resMd.status, 0);
			assert.ok(fs.existsSync(outMd));
			assert.match(fs.readFileSync(outMd, "utf-8"), /## MCPHub Supported AI Clients/);

			const resConflict = spawnSync(
				process.execPath,
				[cliDist, "clients", "--json", "--markdown"],
				{ encoding: "utf-8" },
			);
			assert.equal(resConflict.status, 1);

			const resBadSort = spawnSync(
				process.execPath,
				[cliDist, "clients", "--sort", "bogus", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resBadSort.status, 1);
		} finally {
			fs.rmSync(tmpOut, { recursive: true, force: true });
		}
	}
});

test("v0.64.0 authors command, author aggregation, filtering, and markdown/JSON output", async () => {
	assert.equal(APP_VERSION, "0.71.0");

	const authorsArgs = authorsCommand.args as Record<string, { alias?: string; type?: string }>;
	assert.equal(authorsArgs.search?.alias, "q");
	assert.equal(authorsArgs.category?.alias, "c");
	assert.equal(authorsArgs.limit?.alias, "n");
	assert.equal(authorsArgs.output?.alias, "o");
	assert.equal(authorsArgs.verified?.type, "boolean");
	assert.equal(authorsArgs["summary-only"]?.type, "boolean");

	assert.equal(parseAuthorSort(undefined), "count");
	assert.equal(parseAuthorSort("stars"), "stars");
	assert.throws(() => parseAuthorSort("bogus-sort"), /Invalid --sort value/);

	const fakeServers = [
		{
			name: "phiguard",
			package: "phiguard",
			source: "npm",
			description: "PHI de-identifier",
			category: "security",
			tags: ["hipaa", "sam"],
			author: "tranhoangtu-it",
			verified: true,
			stars: 25,
			config: { command: "npx", args: ["-y", "phiguard", "mcp"] },
		},
		{
			name: "dicomguard",
			package: "dicomguard",
			source: "npm",
			description: "DICOM/Analyze7.5 de-identifier",
			category: "security",
			tags: ["dicom", "analyze"],
			author: "TranHoangTu-IT",
			verified: true,
			stars: 15,
			config: { command: "npx", args: ["-y", "dicomguard", "mcp"] },
		},
		{
			name: "pipe|dev",
			package: "pipe-dev",
			source: "npm",
			description: "Unverified server",
			category: "web",
			tags: ["http"],
			author: "Pipe|Author",
			verified: false,
			stars: 50,
			config: { command: "npx", args: ["-y", "pipe-dev"] },
		},
	];

	const summarized = summarizeAuthors(fakeServers);
	assert.equal(summarized.length, 2);
	const tu = summarized.find((a) => a.author === "tranhoangtu-it");
	assert.ok(tu);
	assert.equal(tu.total, 2);
	assert.equal(tu.verified, 2);
	assert.equal(tu.stars, 40);
	assert.deepEqual(tu.servers, ["dicomguard", "phiguard"]);

	const verifiedSorted = filterAndSortAuthors(summarized, {
		verifiedOnly: true,
		sort: "verified",
	});
	assert.deepEqual(
		verifiedSorted.map((a) => a.author),
		["tranhoangtu-it"],
	);

	const excluded = filterAndSortAuthors(summarized, {
		excludeAuthor: "tranhoangtu-it",
		sort: "stars",
	});
	assert.equal(excluded.length, 1);
	assert.equal(excluded[0]?.author, "Pipe|Author");

	const mdFull = formatAuthorsMarkdown(summarized);
	assert.match(mdFull, /## MCPHub Registry Authors/);
	assert.match(mdFull, /`Pipe\\\|Author`/);
	const mdSummary = formatAuthorsMarkdown(summarized, { summaryOnly: true });
	assert.match(mdSummary, /- \*\*Authors:\*\* `2`/);
	assert.ok(!mdSummary.includes("| Author |"));
	assert.match(formatAuthorsMarkdown([]), /_No authors matched the specified filters\._/);

	const cliDist = path.resolve("cli/dist/index.cjs");
	if (fs.existsSync(cliDist)) {
		const { spawnSync } = await import("node:child_process");
		const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-authors-cli-"));
		try {
			const outMd = path.join(tmpOut, "reports", "authors.md");
			const resJson = spawnSync(
				process.execPath,
				[cliDist, "authors", "-c", "security", "--verified", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resJson.status, 0);
			const parsed = JSON.parse(resJson.stdout) as {
				totalAuthors: number;
				authors: Array<{ author: string; total: number }>;
			};
			assert.ok(parsed.totalAuthors >= 1);
			assert.ok(parsed.authors.some((a) => a.author === "tranhoangtu-it" && a.total >= 2));

			const resSummary = spawnSync(
				process.execPath,
				[cliDist, "authors", "--summary-only", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resSummary.status, 0);
			const sumParsed = JSON.parse(resSummary.stdout) as {
				totalAuthors: number;
				authors?: unknown;
			};
			assert.ok(sumParsed.totalAuthors >= 1);
			assert.equal(sumParsed.authors, undefined);

			const resMd = spawnSync(
				process.execPath,
				[cliDist, "authors", "--markdown", "-n", "5", "-o", outMd],
				{ encoding: "utf-8" },
			);
			assert.equal(resMd.status, 0);
			assert.ok(fs.existsSync(outMd));
			assert.match(fs.readFileSync(outMd, "utf-8"), /## MCPHub Registry Authors/);

			const resConflict = spawnSync(
				process.execPath,
				[cliDist, "authors", "--json", "--markdown"],
				{ encoding: "utf-8" },
			);
			assert.equal(resConflict.status, 1);

			const resBadSort = spawnSync(
				process.execPath,
				[cliDist, "authors", "--sort", "bogus", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resBadSort.status, 1);
		} finally {
			fs.rmSync(tmpOut, { recursive: true, force: true });
		}
	}
});

test("v0.65.0 transports command, protocol resolution, filtering, and markdown/JSON output", async () => {
	assert.equal(APP_VERSION, "0.71.0");

	const transArgs = transportsCommand.args as Record<string, { alias?: string; type?: string }>;
	assert.equal(transArgs.transport?.alias, "t");
	assert.equal(transArgs.category?.alias, "c");
	assert.equal(transArgs.limit?.alias, "n");
	assert.equal(transArgs.output?.alias, "o");
	assert.equal(transArgs.verified?.type, "boolean");
	assert.equal(transArgs["summary-only"]?.type, "boolean");

	assert.equal(parseTransportSort(undefined), "count");
	assert.equal(parseTransportSort("NOENV"), "noenv");
	assert.throws(() => parseTransportSort("invalid-sort"));

	const sampleServers = [
		{
			name: "fs",
			package: "fs",
			source: "npm",
			description: "fs",
			category: "developer-tools",
			tags: ["files"],
			author: "a1",
			verified: true,
			config: { command: "npx", args: ["-y", "fs"], env: {} },
		},
		{
			name: "remote-http",
			package: "remote-http",
			source: "remote",
			description: "http",
			category: "search",
			tags: ["web"],
			author: "a2",
			verified: true,
			config: { type: "http" as const, url: "https://example.org/mcp", env: { TOKEN: "" } },
		},
		{
			name: "legacy-sse",
			package: "legacy-sse",
			source: "remote",
			description: "sse",
			category: "search",
			tags: ["stream"],
			author: "a3",
			verified: false,
			config: { url: "https://example.org/sse" },
		},
	];
	assert.deepEqual(sampleServers.map(resolveServerTransport), ["stdio", "http", "sse"]);

	const summarized = summarizeTransports(sampleServers);
	assert.equal(summarized.length, 3);
	const filtered = filterAndSortTransports(summarized, {
		verifiedOnly: true,
		excludeTransport: "http",
		sort: "name",
		order: "asc",
	});
	assert.deepEqual(
		filtered.map((t) => t.transport),
		["stdio"],
	);

	const mdFull = formatTransportsMarkdown(summarized);
	assert.match(mdFull, /## MCPHub Registry Transports/);
	assert.match(mdFull, /\| `stdio` \| `1` \| `1` \| `1` \|/);

	const mdSummary = formatTransportsMarkdown(summarized, { summaryOnly: true });
	assert.match(mdSummary, /\*\*Transports:\*\* `3`/);
	assert.doesNotMatch(mdSummary, /\| Transport \|/);

	const { spawnSync } = await import("node:child_process");
	const cliDist = path.resolve(import.meta.dirname, "..", "dist", "index.cjs");
	if (fs.existsSync(cliDist)) {
		const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-transports-"));
		const outMd = path.join(tmpOut, "transports.md");
		try {
			const resJson = spawnSync(process.execPath, [cliDist, "transports", "--verified", "--json"], {
				encoding: "utf-8",
			});
			assert.equal(resJson.status, 0);
			const parsed = JSON.parse(resJson.stdout) as {
				totalTransports: number;
				totalEntries: number;
				transports: Array<{ transport: string; total: number }>;
			};
			assert.ok(parsed.totalTransports >= 1);
			assert.ok(parsed.totalEntries >= 10);

			const resAllJson = spawnSync(process.execPath, [cliDist, "transports", "--json"], {
				encoding: "utf-8",
			});
			assert.equal(resAllJson.status, 0);
			const parsedAll = JSON.parse(resAllJson.stdout) as { totalEntries: number };
			assert.ok(parsedAll.totalEntries >= 50);

			const resMd = spawnSync(
				process.execPath,
				[cliDist, "transports", "--markdown", "-o", outMd],
				{ encoding: "utf-8" },
			);
			assert.equal(resMd.status, 0);
			assert.ok(fs.existsSync(outMd));
			assert.match(fs.readFileSync(outMd, "utf-8"), /## MCPHub Registry Transports/);

			const resConflict = spawnSync(
				process.execPath,
				[cliDist, "transports", "--json", "--markdown"],
				{ encoding: "utf-8" },
			);
			assert.equal(resConflict.status, 1);
		} finally {
			fs.rmSync(tmpOut, { recursive: true, force: true });
		}
	}
});

test("v0.66.0 env-vars command, placeholder aggregation, filtering, and markdown/JSON output", async () => {
	assert.equal(APP_VERSION, "0.71.0");

	const envArgs = envVarsCommand.args as Record<string, { alias?: string; type?: string }>;
	assert.equal(envArgs.env?.alias, "e");
	assert.equal(envArgs.category?.alias, "c");
	assert.equal(envArgs.limit?.alias, "n");
	assert.equal(envArgs.output?.alias, "o");
	assert.equal(envArgs.verified?.type, "boolean");
	assert.equal(envArgs["required-only"]?.type, "boolean");
	assert.equal(envArgs["summary-only"]?.type, "boolean");

	assert.equal(parseEnvVarSort(undefined), "count");
	assert.equal(parseEnvVarSort("REQUIRED"), "required");
	assert.throws(() => parseEnvVarSort("invalid-sort"));

	const sampleServers = [
		{
			name: "github",
			package: "@modelcontextprotocol/server-github",
			source: "npm",
			description: "github",
			category: "developer-tools",
			tags: ["git"],
			author: "a1",
			verified: true,
			config: { command: "npx", args: ["-y", "gh"], env: { GITHUB_TOKEN: "" } },
		},
		{
			name: "gh-enterprise",
			package: "gh-enterprise",
			source: "npm",
			description: "gh-ent",
			category: "developer-tools",
			tags: ["git", "enterprise"],
			author: "a2",
			verified: false,
			config: {
				command: "npx",
				args: ["-y", "gh-ent"],
				env: { GITHUB_TOKEN: "ghp_default", ENT_HOST: "https://ghe.local" },
			},
		},
		{
			name: "brave-search",
			package: "@modelcontextprotocol/server-brave-search",
			source: "npm",
			description: "brave",
			category: "search",
			tags: ["web"],
			author: "a3",
			verified: true,
			config: { command: "npx", args: ["-y", "brave"], env: { BRAVE_API_KEY: "" } },
		},
	];

	const summarized = summarizeEnvVars(sampleServers);
	assert.equal(summarized.length, 3);
	const ghToken = summarized.find((item) => item.envVar === "GITHUB_TOKEN");
	assert.ok(ghToken);
	assert.equal(ghToken.total, 2);
	assert.equal(ghToken.verified, 1);
	assert.equal(ghToken.required, 1);
	assert.equal(ghToken.hasDefault, 1);

	const filtered = filterAndSortEnvVars(summarized, {
		verifiedOnly: true,
		requiredOnly: true,
		excludeEnvVar: "BRAVE_API_KEY",
		sort: "name",
		order: "asc",
	});
	assert.deepEqual(
		filtered.map((item) => item.envVar),
		["GITHUB_TOKEN"],
	);

	const mdFull = formatEnvVarsMarkdown(summarized);
	assert.match(mdFull, /## MCPHub Registry Environment Variables/);
	assert.match(mdFull, /\| `GITHUB_TOKEN` \| `2` \| `1` \| `1` \| `1` \|/);

	const mdSummary = formatEnvVarsMarkdown(summarized, { summaryOnly: true });
	assert.match(mdSummary, /\*\*Environment Variables:\*\* `3`/);
	assert.doesNotMatch(mdSummary, /\| Env Variable \|/);

	const { spawnSync } = await import("node:child_process");
	const cliDist = path.resolve(import.meta.dirname, "..", "dist", "index.cjs");
	if (fs.existsSync(cliDist)) {
		const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-env-vars-"));
		const outMd = path.join(tmpOut, "env-vars.md");
		try {
			const resJson = spawnSync(
				process.execPath,
				[cliDist, "env-vars", "--verified", "--required-only", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resJson.status, 0);
			const parsed = JSON.parse(resJson.stdout) as {
				totalEnvVars: number;
				totalReferences: number;
				totalRequired: number;
				envVars: Array<{ envVar: string; required: number }>;
			};
			assert.ok(parsed.totalEnvVars >= 5);
			assert.ok(parsed.totalRequired >= 5);
			assert.ok(parsed.envVars.every((item) => item.required > 0));

			const resSummaryJson = spawnSync(
				process.execPath,
				[cliDist, "env-vars", "--summary-only", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resSummaryJson.status, 0);
			const parsedSummary = JSON.parse(resSummaryJson.stdout) as {
				totalEnvVars: number;
				envVars?: unknown;
			};
			assert.ok(parsedSummary.totalEnvVars >= 5);
			assert.equal(parsedSummary.envVars, undefined);

			const resMd = spawnSync(process.execPath, [cliDist, "env-vars", "--markdown", "-o", outMd], {
				encoding: "utf-8",
			});
			assert.equal(resMd.status, 0);
			assert.ok(fs.existsSync(outMd));
			assert.match(fs.readFileSync(outMd, "utf-8"), /## MCPHub Registry Environment Variables/);

			const resConflict = spawnSync(
				process.execPath,
				[cliDist, "env-vars", "--json", "--markdown"],
				{ encoding: "utf-8" },
			);
			assert.equal(resConflict.status, 1);
		} finally {
			fs.rmSync(tmpOut, { recursive: true, force: true });
		}
	}
});

test("v0.67.0 sources command, registry aggregation, filtering, healthcare metadata sync, and markdown/JSON output", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	assert.equal(sourcesCommand.meta?.name, "sources");
	assert.equal(parseSourceSort(undefined), "count");
	assert.equal(parseSourceSort("verified"), "verified");
	assert.equal(parseSourceSort("noenv"), "noenv");
	assert.throws(() => parseSourceSort("unknown"));

	const sampleServers: RegistryServer[] = [
		{
			name: "phiguard",
			package: "phiguard",
			source: "npm",
			description: "PHI de-identification MCP",
			category: "security",
			tags: ["hipaa", "bioc"],
			author: "tranhoangtu-it",
			verified: true,
			config: { command: "npx", args: ["-y", "phiguard", "mcp"] },
		},
		{
			name: "biomcp",
			package: "biomcp",
			source: "pypi",
			description: "Biomedical research MCP",
			category: "research",
			tags: ["pubmed"],
			author: "a2",
			verified: false,
			config: { command: "uvx", args: ["biomcp"], env: { NCBI_API_KEY: "" } },
		},
		{
			name: "remote-docs",
			package: "remote-docs",
			source: "remote",
			description: "Remote docs MCP",
			category: "docs",
			tags: ["docs"],
			author: "a3",
			verified: true,
			config: { type: "http", url: "https://mcp.example.com/sse" },
		},
	];

	const summarized = summarizeSources(sampleServers);
	assert.equal(summarized.length, 3);
	const npmSummary = summarized.find((item) => item.source === "npm");
	assert.ok(npmSummary);
	assert.equal(npmSummary.total, 1);
	assert.equal(npmSummary.verified, 1);
	assert.equal(npmSummary.noEnv, 1);

	const filtered = filterAndSortSources(summarized, {
		verifiedOnly: true,
		excludeSource: "remote",
		sort: "name",
		order: "asc",
	});
	assert.deepEqual(
		filtered.map((item) => item.source),
		["npm"],
	);

	const mdFull = formatSourcesMarkdown(summarized);
	assert.match(mdFull, /## MCPHub Registry Sources/);
	assert.match(mdFull, /\| `npm` \| `1` \| `1` \| `1` \| security \|/);

	const mdSummary = formatSourcesMarkdown(summarized, { summaryOnly: true });
	assert.match(mdSummary, /\*\*Sources:\*\* `3`/);
	assert.doesNotMatch(mdSummary, /\| Source \|/);

	const phiCard = findServer("phiguard");
	const dicomCard = findServer("dicomguard");
	assert.ok(phiCard);
	assert.ok(dicomCard);
	assert.match(phiCard.description, /mzTab/);
	assert.match(phiCard.description, /BioC/);
	assert.match(dicomCard.description, /33-tool/);
	assert.match(dicomCard.description, /RDA/);

	const { spawnSync } = await import("node:child_process");
	const cliDist = path.resolve(import.meta.dirname, "..", "dist", "index.cjs");
	if (fs.existsSync(cliDist)) {
		const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-sources-"));
		const outMd = path.join(tmpOut, "sources.md");
		try {
			const resJson = spawnSync(process.execPath, [cliDist, "sources", "--verified", "--json"], {
				encoding: "utf-8",
			});
			assert.equal(resJson.status, 0);
			const parsed = JSON.parse(resJson.stdout) as {
				totalSources: number;
				totalEntries: number;
				totalVerified: number;
				sources: Array<{ source: string; total: number; verified: number }>;
			};
			assert.ok(parsed.totalSources >= 1);
			assert.ok(parsed.totalVerified >= 1);
			assert.ok(parsed.sources.every((item) => item.verified > 0));

			const resSummaryJson = spawnSync(
				process.execPath,
				[cliDist, "sources", "--summary-only", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resSummaryJson.status, 0);
			const parsedSummary = JSON.parse(resSummaryJson.stdout) as {
				totalSources: number;
				sources?: unknown;
			};
			assert.ok(parsedSummary.totalSources >= 1);
			assert.equal(parsedSummary.sources, undefined);

			const resMd = spawnSync(process.execPath, [cliDist, "sources", "--markdown", "-o", outMd], {
				encoding: "utf-8",
			});
			assert.equal(resMd.status, 0);
			assert.ok(fs.existsSync(outMd));
			assert.match(fs.readFileSync(outMd, "utf-8"), /## MCPHub Registry Sources/);

			const resConflict = spawnSync(
				process.execPath,
				[cliDist, "sources", "--json", "--markdown"],
				{ encoding: "utf-8" },
			);
			assert.equal(resConflict.status, 1);
		} finally {
			fs.rmSync(tmpOut, { recursive: true, force: true });
		}
	}
});

test("v0.68.0 links command, URL domain aggregation, coverage audit, healthcare card sync, and markdown/JSON output", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	assert.equal(linksCommand.meta?.name, "links");
	assert.equal(parseLinkType(undefined), "all");
	assert.equal(parseLinkType("repo"), "repo");
	assert.equal(parseLinkType("homepage"), "homepage");
	assert.throws(() => parseLinkType("invalid"));
	assert.equal(parseLinkSort(undefined), "count");
	assert.equal(parseLinkSort("domain"), "domain");
	assert.equal(parseLinkSort("repo"), "repo");
	assert.throws(() => parseLinkSort("unknown"));
	assert.equal(extractUrlDomain("https://www.github.com/tranhoangtu-it/mcphub"), "github.com");
	assert.equal(extractUrlDomain("not a url"), "invalid-url");

	const sampleServers: RegistryServer[] = [
		{
			name: "phiguard",
			package: "phiguard",
			source: "npm",
			description: "PHI de-identification MCP",
			category: "security",
			tags: ["hipaa", "sdrf"],
			author: "tranhoangtu-it",
			verified: true,
			config: { command: "npx", args: ["-y", "phiguard", "mcp"] },
			links: {
				repo: "https://github.com/tranhoangtu-it/phiguard",
				docs: "https://tranhoangtu-it.github.io/phiguard/",
				homepage: "https://tranhoangtu-it.github.io/phiguard/",
			},
		},
		{
			name: "dicomguard",
			package: "dicomguard",
			source: "npm",
			description: "DICOM & aECG imaging MCP",
			category: "security",
			tags: ["dicom", "aecg"],
			author: "tranhoangtu-it",
			verified: true,
			config: { command: "npx", args: ["-y", "dicomguard", "mcp"] },
			links: {
				repo: "https://github.com/tranhoangtu-it/dicomguard",
			},
		},
		{
			name: "orphan-mcp",
			package: "orphan-mcp",
			source: "pypi",
			description: "Server without links",
			category: "utility",
			tags: ["util"],
			author: "other",
			verified: false,
			config: { command: "uvx", args: ["orphan-mcp"] },
		},
	];

	const audit = auditServerLinkCoverage(sampleServers);
	assert.equal(audit.totalServers, 3);
	assert.equal(audit.withRepo, 2);
	assert.equal(audit.withDocs, 1);
	assert.equal(audit.withHomepage, 1);
	assert.equal(audit.missingRepoAndDocs, 1);
	assert.deepEqual(audit.missingServers, ["orphan-mcp"]);

	const domains = summarizeServerLinks(sampleServers, "all");
	assert.equal(domains.length, 2);
	const gh = domains.find((d) => d.domain === "github.com");
	assert.ok(gh);
	assert.equal(gh.repoCount, 2);
	assert.equal(gh.servers, 2);
	const filtered = filterAndSortDomains(domains, {
		domain: "github.com",
		sort: "domain",
		order: "asc",
	});
	assert.deepEqual(
		filtered.map((d) => d.domain),
		["github.com"],
	);

	const mdFull = formatLinksMarkdown(domains, audit);
	assert.match(mdFull, /## MCPHub Registry Links/);
	assert.match(mdFull, /\| `github\.com` \| `2` \| `2` \| `2` \| `0` \|/);

	const mdSummary = formatLinksMarkdown(domains, audit, { summaryOnly: true });
	assert.match(mdSummary, /\*\*Repo Links:\*\* `2`/);
	assert.doesNotMatch(mdSummary, /\| Domain \|/);

	const phiCard = findServer("phiguard");
	const dicomCard = findServer("dicomguard");
	assert.ok(phiCard);
	assert.ok(dicomCard);
	assert.match(phiCard.description, /i2b2/);
	assert.match(phiCard.description, /SDRF/);
	assert.match(dicomCard.description, /33-tool/);
	assert.match(dicomCard.description, /Bruker/);
	assert.match(dicomCard.description, /aECG/);

	const { spawnSync } = await import("node:child_process");
	const cliDist = path.resolve(import.meta.dirname, "..", "dist", "index.cjs");
	if (fs.existsSync(cliDist)) {
		const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-links-"));
		const outMd = path.join(tmpOut, "links.md");
		try {
			const resJson = spawnSync(process.execPath, [cliDist, "links", "--verified", "--json"], {
				encoding: "utf-8",
			});
			assert.equal(resJson.status, 0);
			const parsed = JSON.parse(resJson.stdout) as {
				totalDomains: number;
				totalLinks: number;
				coverage: { totalServers: number; withRepo: number };
				domains: Array<{ domain: string; totalLinks: number }>;
			};
			assert.ok(parsed.totalDomains >= 1);
			assert.ok(parsed.totalLinks >= 1);
			assert.ok(parsed.coverage.withRepo >= 1);

			const resMissing = spawnSync(
				process.execPath,
				[cliDist, "links", "--missing-only", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resMissing.status, 0);
			const parsedMissing = JSON.parse(resMissing.stdout) as {
				missingServers?: string[];
			};
			assert.ok(Array.isArray(parsedMissing.missingServers));

			const resMd = spawnSync(process.execPath, [cliDist, "links", "--markdown", "-o", outMd], {
				encoding: "utf-8",
			});
			assert.equal(resMd.status, 0);
			assert.ok(fs.existsSync(outMd));
			assert.match(fs.readFileSync(outMd, "utf-8"), /## MCPHub Registry Links/);

			const resConflict = spawnSync(process.execPath, [cliDist, "links", "--json", "--markdown"], {
				encoding: "utf-8",
			});
			assert.equal(resConflict.status, 1);
		} finally {
			fs.rmSync(tmpOut, { recursive: true, force: true });
		}
	}
});

test("v0.69.0 packages command, scope/runtime aggregation, healthcare card sync (mzid/GFF3 + 29-tool ISHNE/VTK), and markdown/JSON output", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	assert.equal(packagesCommand.meta?.name, "packages");
	assert.equal(parsePackageKind(undefined), "all");
	assert.equal(parsePackageKind("scoped"), "scoped");
	assert.equal(parsePackageKind("unscoped"), "unscoped");
	assert.throws(() => parsePackageKind("bad-kind"));
	assert.equal(parsePackageSort(undefined), "count");
	assert.equal(parsePackageSort("name"), "name");
	assert.equal(parsePackageSort("verified"), "verified");
	assert.throws(() => parsePackageSort("bad-sort"));
	assert.equal(extractPackageScope("@modelcontextprotocol/server-git"), "@modelcontextprotocol");
	assert.equal(extractPackageScope("phiguard"), null);

	const sampleServers: RegistryServer[] = [
		{
			name: "phiguard",
			package: "phiguard",
			source: "npm",
			description: "PHI de-identification MCP",
			category: "security",
			tags: ["hipaa", "gff3"],
			author: "tranhoangtu-it",
			verified: true,
			config: { command: "npx", args: ["-y", "phiguard", "mcp"] },
		},
		{
			name: "dicomguard",
			package: "dicomguard",
			source: "npm",
			description: "DICOM & VTK imaging MCP",
			category: "security",
			tags: ["dicom", "vtk"],
			author: "tranhoangtu-it",
			verified: true,
			config: { command: "npx", args: ["-y", "dicomguard", "mcp"] },
		},
		{
			name: "mcp-git-a",
			package: "@modelcontextprotocol/server-git",
			source: "npm",
			description: "Git MCP A",
			category: "developer-tools",
			tags: ["git"],
			author: "mcp",
			verified: true,
			config: { command: "npx", args: ["-y", "@modelcontextprotocol/server-git"] },
		},
		{
			name: "mcp-git-b",
			package: "@modelcontextprotocol/server-git",
			source: "npm",
			description: "Git MCP B",
			category: "developer-tools",
			tags: ["git"],
			author: "mcp",
			verified: false,
			config: { command: "npx", args: ["-y", "@modelcontextprotocol/server-git"] },
		},
		{
			name: "fetch-py",
			package: "mcp-server-fetch",
			source: "pypi",
			description: "Fetch MCP",
			category: "utility",
			tags: ["http"],
			author: "mcp",
			verified: true,
			config: { command: "uvx", args: ["mcp-server-fetch"] },
		},
	];

	const fetchEntry = sampleServers[4];
	assert.ok(fetchEntry);
	assert.equal(resolvePackageRuntime(fetchEntry), "uvx");

	const fullReport = buildPackagesReport(sampleServers);
	assert.equal(fullReport.audit.totalServers, 5);
	assert.equal(fullReport.audit.uniquePackages, 4);
	assert.equal(fullReport.audit.scopedPackages, 1);
	assert.equal(fullReport.audit.unscopedPackages, 3);
	assert.equal(fullReport.audit.duplicatePackages, 1);

	const sharedPkg = fullReport.packages.find(
		(p) => p.packageName === "@modelcontextprotocol/server-git",
	);
	assert.ok(sharedPkg);
	assert.equal(sharedPkg.servers, 2);
	assert.equal(sharedPkg.scope, "@modelcontextprotocol");

	const scopedOnly = buildPackagesReport(sampleServers, { scopedOnly: true });
	assert.equal(scopedOnly.packages.length, 1);
	assert.equal(scopedOnly.packages[0]?.packageName, "@modelcontextprotocol/server-git");

	const dupOnly = buildPackagesReport(sampleServers, { duplicatesOnly: true });
	assert.equal(dupOnly.packages.length, 1);

	const tableOut = formatPackagesTable(fullReport);
	assert.match(tableOut, /Registry Packages \(5 servers, 4 unique packages\)/);
	assert.match(tableOut, /npx=4, uvx=1/);

	const mdFull = formatPackagesMarkdown(fullReport);
	assert.match(mdFull, /## MCPHub Registry Packages/);
	assert.match(mdFull, /\| `@modelcontextprotocol\/server-git` \| `npm` \| `npx` \| `2` \| `1` \|/);

	const mdSummary = formatPackagesMarkdown(fullReport, { summaryOnly: true });
	assert.match(mdSummary, /\*\*Shared:\*\* `1`/);
	assert.doesNotMatch(mdSummary, /\| Package \|/);

	const phiCard = findServer("phiguard");
	const dicomCard = findServer("dicomguard");
	assert.ok(phiCard);
	assert.ok(dicomCard);
	assert.match(phiCard.description, /mzid/);
	assert.match(phiCard.description, /GFF3/);
	assert.match(dicomCard.description, /33-tool/);
	assert.match(dicomCard.description, /ISHNE/);
	assert.match(dicomCard.description, /VTK/);

	const { spawnSync } = await import("node:child_process");
	const cliDist = path.resolve(import.meta.dirname, "..", "dist", "index.cjs");
	if (fs.existsSync(cliDist)) {
		const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-packages-"));
		const outMd = path.join(tmpOut, "packages.md");
		try {
			const resJson = spawnSync(
				process.execPath,
				[cliDist, "packages", "--verified", "--scoped-only", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resJson.status, 0);
			const parsed = JSON.parse(resJson.stdout) as {
				kind: string;
				audit: { totalServers: number; uniquePackages: number; scopedPackages: number };
				packages: Array<{ packageName: string }>;
			};
			assert.equal(parsed.kind, "scoped");
			assert.ok(parsed.audit.scopedPackages >= 1);
			assert.ok(parsed.packages.length >= 1);

			const resMd = spawnSync(
				process.execPath,
				[cliDist, "packages", "--top", "5", "--markdown", "-o", outMd],
				{ encoding: "utf-8" },
			);
			assert.equal(resMd.status, 0);
			assert.ok(fs.existsSync(outMd));
			assert.match(fs.readFileSync(outMd, "utf-8"), /## MCPHub Registry Packages/);

			const resConflict = spawnSync(
				process.execPath,
				[cliDist, "packages", "--json", "--markdown"],
				{ encoding: "utf-8" },
			);
			assert.equal(resConflict.status, 1);
		} finally {
			fs.rmSync(tmpOut, { recursive: true, force: true });
		}
	}
});

test("v0.70.0 health command, metadata readiness scoring, healthcare card sync (mzML/PepXML + 31-tool STL/PLY), and CLI gates", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	assert.equal(healthCommand.meta?.name, "health");
	assert.equal(parseHealthStatus(undefined), "all");
	assert.equal(parseHealthStatus("needs-work"), "needs-work");
	assert.throws(() => parseHealthStatus("broken"), /Invalid --status value/);
	assert.equal(parseHealthSort(undefined), "score");
	assert.equal(parseHealthSort("issues"), "issues");
	assert.throws(() => parseHealthSort("stars"), /Invalid --sort value/);
	assert.equal(parseScoreThreshold("85", "--min-score"), 85);
	assert.throws(() => parseScoreThreshold("120", "--fail-below"), /between 0 and 100/);

	const perfect = evaluateServerHealth({
		name: "alpha",
		package: "@org/alpha",
		source: "npm",
		description: "Complete server metadata card with clear concise operational summary.",
		category: "developer",
		tags: ["git", "ci"],
		author: "tranhoangtu-it",
		verified: true,
		config: { command: "npx", args: ["-y", "@org/alpha"] },
		links: {
			repo: "https://github.com/org/alpha",
			docs: "https://docs.example.com/alpha",
			homepage: "https://example.com/alpha",
		},
	});
	assert.equal(perfect.score, 100);
	assert.equal(perfect.tier, "ready");
	assert.deepEqual(perfect.issues, []);

	const incomplete = evaluateServerHealth({
		name: "beta",
		package: "",
		source: "remote",
		description: "Too short",
		category: "web",
		tags: ["only-one"],
		author: "",
		verified: false,
		config: { type: "http", url: "http://insecure.example.com" },
		links: { repo: "https://github.com/org/beta" },
	});
	assert.equal(incomplete.score, 20);
	assert.equal(incomplete.tier, "needs-work");
	assert.ok(incomplete.issues.includes("unverified-card"));
	assert.ok(incomplete.issues.includes("description-too-short"));
	assert.ok(incomplete.issues.includes("insecure-or-missing-url"));
	assert.ok(incomplete.issues.includes("missing-https-docs"));

	const realServers = listAllServers();
	const report = buildHealthReport(realServers, { sort: "score", order: "desc" });
	assert.equal(report.audit.totalServers, realServers.length);
	assert.ok(report.audit.averageScore >= 50);

	const phiCard = findServer("phiguard");
	const dicomCard = findServer("dicomguard");
	assert.ok(phiCard);
	assert.ok(dicomCard);
	assert.match(phiCard.description, /mzML/);
	assert.match(phiCard.description, /PepXML/);
	assert.match(dicomCard.description, /33-tool/);
	assert.match(dicomCard.description, /STL/);
	assert.match(dicomCard.description, /PLY/);
	assert.ok(phiCard.description.length <= 200);
	assert.ok(dicomCard.description.length <= 200);
	assert.equal(evaluateServerHealth(phiCard).score, 100);
	assert.equal(evaluateServerHealth(dicomCard).score, 100);

	const tableOut = formatHealthTable(report);
	assert.match(tableOut, /Registry Health \(/);
	const mdOut = formatHealthMarkdown(report);
	assert.match(mdOut, /## MCPHub Registry Health/);
	const mdSummary = formatHealthMarkdown(report, { summaryOnly: true });
	assert.match(mdSummary, /\*\*Tiers:\*\*/);
	assert.doesNotMatch(mdSummary, /\| Server \|/);

	const { spawnSync } = await import("node:child_process");
	const cliDist = path.resolve(import.meta.dirname, "..", "dist", "index.cjs");
	if (fs.existsSync(cliDist)) {
		const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-health-"));
		const outMd = path.join(tmpOut, "health.md");
		try {
			const resJson = spawnSync(
				process.execPath,
				[cliDist, "health", "--verified", "--min-score", "80", "--json"],
				{ encoding: "utf-8" },
			);
			assert.equal(resJson.status, 0);
			const parsed = JSON.parse(resJson.stdout) as {
				audit: { totalServers: number; averageScore: number };
				servers: Array<{ name: string; score: number }>;
			};
			assert.ok(parsed.audit.totalServers >= 1);
			assert.ok(parsed.servers.every((s) => s.score >= 80));

			const resMd = spawnSync(
				process.execPath,
				[cliDist, "health", "--top", "5", "--markdown", "-o", outMd],
				{ encoding: "utf-8" },
			);
			assert.equal(resMd.status, 0);
			assert.ok(fs.existsSync(outMd));
			assert.match(fs.readFileSync(outMd, "utf-8"), /## MCPHub Registry Health/);

			const resFailBelow = spawnSync(
				process.execPath,
				[cliDist, "health", "--summary-only", "--fail-below", "100"],
				{ encoding: "utf-8" },
			);
			assert.equal(resFailBelow.status, report.servers.some((s) => s.score < 100) ? 1 : 0);

			const resConflict = spawnSync(process.execPath, [cliDist, "health", "--json", "--markdown"], {
				encoding: "utf-8",
			});
			assert.equal(resConflict.status, 1);
		} finally {
			fs.rmSync(tmpOut, { recursive: true, force: true });
		}
	}
});

test("v0.71.0 coverage command, category x source matrix, healthcare card sync (MGF/mzXML + 33-tool OBJ/TRK), and markdown/JSON output", async () => {
	assert.equal(APP_VERSION, "0.71.0");
	assert.equal(coverageCommand.meta?.name, "coverage");
	assert.equal(parseCoverageSort(undefined), "total");
	assert.equal(parseCoverageSort("rate"), "rate");
	assert.throws(() => parseCoverageSort("stars"), /Invalid --sort value/);

	const sampleServers: RegistryServer[] = [
		{
			name: "s1",
			package: "p1",
			source: "npm",
			description: "Verified developer server with HTTPS docs link.",
			category: "developer",
			tags: ["dev", "git"],
			author: "a1",
			verified: true,
			config: { command: "npx", args: ["-y", "p1"] },
			links: { docs: "https://docs.example.com/p1" },
		},
		{
			name: "s2",
			package: "p2",
			source: "pypi",
			description: "Unverified developer server needing API key.",
			category: "developer",
			tags: ["dev"],
			author: "a2",
			verified: false,
			config: { command: "uvx", args: ["p2"], env: { API_KEY: "demo" } },
			links: {},
		},
		{
			name: "s3",
			package: "p3",
			source: "npm",
			description: "Verified security server with no env vars.",
			category: "security",
			tags: ["sec", "hipaa"],
			author: "a3",
			verified: true,
			config: { command: "npx", args: ["-y", "p3"] },
			links: { docs: "https://docs.example.com/p3" },
		},
	];

	const report = buildCoverageReport(sampleServers, { sort: "rate", order: "desc" });
	assert.equal(report.audit.totalServers, 3);
	assert.equal(report.audit.totalCategories, 2);
	assert.equal(report.audit.verifiedServers, 2);
	assert.equal(report.audit.noEnvServers, 2);
	assert.equal(report.audit.withDocsServers, 2);
	assert.equal(report.categories[0]?.category, "security");
	assert.equal(report.categories[0]?.verifiedRatePct, 100);
	assert.equal(report.categories[1]?.category, "developer");
	assert.equal(report.categories[1]?.sources.npm, 1);
	assert.equal(report.categories[1]?.sources.pypi, 1);

	const phiCard = findServer("phiguard");
	const dicomCard = findServer("dicomguard");
	assert.ok(phiCard);
	assert.ok(dicomCard);
	assert.match(phiCard.description, /MGF/);
	assert.match(phiCard.description, /mzXML/);
	assert.match(dicomCard.description, /33-tool/);
	assert.match(dicomCard.description, /OBJ/);
	assert.match(dicomCard.description, /TRK/);
	assert.ok(phiCard.description.length <= 200);
	assert.ok(dicomCard.description.length <= 200);

	const tableOut = formatCoverageTable(report);
	assert.match(tableOut, /Registry Coverage \(3 servers across 2 categories/);
	const mdOut = formatCoverageMarkdown(report);
	assert.match(mdOut, /## MCPHub Registry Coverage/);
	const mdSummary = formatCoverageMarkdown(report, { summaryOnly: true });
	assert.match(mdSummary, /\*\*No-Env:\*\*/);
	assert.doesNotMatch(mdSummary, /\| Category \|/);

	const { spawnSync } = await import("node:child_process");
	const cliDist = path.resolve(import.meta.dirname, "..", "dist", "index.cjs");
	if (fs.existsSync(cliDist)) {
		const tmpOut = fs.mkdtempSync(path.join(os.tmpdir(), "mcphub-coverage-"));
		const outMd = path.join(tmpOut, "coverage.md");
		try {
			const resJson = spawnSync(process.execPath, [cliDist, "coverage", "--verified", "--json"], {
				encoding: "utf-8",
			});
			assert.equal(resJson.status, 0);
			const parsed = JSON.parse(resJson.stdout) as {
				audit: { totalServers: number; totalCategories: number };
				categories: Array<{ category: string; verifiedRatePct: number }>;
			};
			assert.ok(parsed.audit.totalServers >= 1);
			assert.ok(parsed.categories.every((c) => c.verifiedRatePct === 100));

			const resMd = spawnSync(
				process.execPath,
				[cliDist, "coverage", "--top", "4", "--markdown", "-o", outMd],
				{ encoding: "utf-8" },
			);
			assert.equal(resMd.status, 0);
			assert.ok(fs.existsSync(outMd));
			assert.match(fs.readFileSync(outMd, "utf-8"), /## MCPHub Registry Coverage/);

			const resConflict = spawnSync(
				process.execPath,
				[cliDist, "coverage", "--json", "--markdown"],
				{ encoding: "utf-8" },
			);
			assert.equal(resConflict.status, 1);
		} finally {
			fs.rmSync(tmpOut, { recursive: true, force: true });
		}
	}
});
