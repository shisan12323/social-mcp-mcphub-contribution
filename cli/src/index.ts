#!/usr/bin/env node
import { defineCommand, runMain } from "citty";
import { auditCommand } from "./commands/audit-command.js";
import { authorsCommand } from "./commands/authors-command.js";
import { bundleCommand } from "./commands/bundle-command.js";
import { categoriesCommand } from "./commands/categories-command.js";
import { clientsCommand } from "./commands/clients-command.js";
import { coverageCommand } from "./commands/coverage-command.js";
import { diffCommand } from "./commands/diff-command.js";
import { doctorCommand } from "./commands/doctor-command.js";
import { envVarsCommand } from "./commands/env-vars-command.js";
import { exportCommand } from "./commands/export-command.js";
import { healthCommand } from "./commands/health-command.js";
import { importCommand } from "./commands/import-command.js";
import { infoCommand } from "./commands/info-command.js";
import { installCommand } from "./commands/install-command.js";
import { linksCommand } from "./commands/links-command.js";
import { listCommand } from "./commands/list-command.js";
import { packagesCommand } from "./commands/packages-command.js";
import { searchCommand } from "./commands/search-command.js";
import { sourcesCommand } from "./commands/sources-command.js";
import { statsCommand } from "./commands/stats-command.js";
import { statusCommand } from "./commands/status-command.js";
import { syncCommand } from "./commands/sync-command.js";
import { tagsCommand } from "./commands/tags-command.js";
import { transportsCommand } from "./commands/transports-command.js";
import { uninstallCommand } from "./commands/uninstall-command.js";
import { APP_NAME, APP_VERSION } from "./utils/constants.js";

const main = defineCommand({
	meta: {
		name: APP_NAME,
		version: APP_VERSION,
		description: "Curated MCP server registry — install servers to any AI client",
	},
	subCommands: {
		list: listCommand,
		categories: categoriesCommand,
		clients: clientsCommand,
		authors: authorsCommand,
		transports: transportsCommand,
		sources: sourcesCommand,
		links: linksCommand,
		packages: packagesCommand,
		health: healthCommand,
		coverage: coverageCommand,
		"env-vars": envVarsCommand,
		tags: tagsCommand,
		search: searchCommand,
		info: infoCommand,
		install: installCommand,
		uninstall: uninstallCommand,
		remove: uninstallCommand,
		status: statusCommand,
		doctor: doctorCommand,
		audit: auditCommand,
		diff: diffCommand,
		sync: syncCommand,
		export: exportCommand,
		import: importCommand,
		bundle: bundleCommand,
		stats: statsCommand,
	},
});

runMain(main);
