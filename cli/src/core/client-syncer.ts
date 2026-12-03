import { getClientByType, getValidClientTypes } from "../clients/client-detector.js";
import type { ClientType } from "../clients/types.js";

export interface SyncClientTargetResult {
	client: ClientType;
	displayName: string;
	synced: string[];
	skipped: string[];
	pruned: string[];
}

export interface SyncReport {
	from: ClientType;
	sourceServerCount: number;
	dryRun: boolean;
	overwrite: boolean;
	prune: boolean;
	targets: SyncClientTargetResult[];
}

export interface SyncOptions {
	from: ClientType;
	to?: ClientType;
	dryRun?: boolean;
	overwrite?: boolean;
	prune?: boolean;
	servers?: string[];
	excludeServers?: string[];
}

/**
 * Copies MCP server entries from one AI client config to one explicit target
 * client or to all other detected AI clients, preserving existing entries unless
 * `overwrite` is enabled.
 */
export function syncClientServers(options: SyncOptions): SyncReport {
	const dryRun = options.dryRun ?? false;
	const overwrite = options.overwrite ?? false;
	const prune = options.prune ?? false;
	const valid = new Set(getValidClientTypes());

	if (!valid.has(options.from)) {
		throw new Error(`Unknown source client "${options.from}".`);
	}
	if (options.to && !valid.has(options.to)) {
		throw new Error(`Unknown target client "${options.to}".`);
	}
	if (options.to && options.to === options.from) {
		throw new Error(`Source and target client cannot be the same ("${options.from}").`);
	}

	const fromHandler = getClientByType(options.from);
	const sourceServers = fromHandler.listServers();
	const allowList =
		options.servers && options.servers.length > 0
			? new Set(options.servers.map((name) => name.trim()).filter(Boolean))
			: null;
	const excludeSet = new Set(
		(options.excludeServers ?? []).map((name) => name.trim().toLowerCase()).filter(Boolean),
	);
	const sourceNames = Object.keys(sourceServers)
		.filter(
			(name) => (allowList ? allowList.has(name) : true) && !excludeSet.has(name.toLowerCase()),
		)
		.sort();

	const targetTypes: ClientType[] = options.to
		? [options.to]
		: getValidClientTypes().filter(
				(clientType) => clientType !== options.from && getClientByType(clientType).isInstalled(),
			);

	const targets: SyncClientTargetResult[] = [];
	for (const clientType of targetTypes) {
		const targetHandler = getClientByType(clientType);
		const existing = targetHandler.listServers();
		const synced: string[] = [];
		const skipped: string[] = [];
		const pruned: string[] = [];

		for (const name of sourceNames) {
			const entry = sourceServers[name];
			if (!entry) continue;
			if (Object.hasOwn(existing, name) && !overwrite) {
				skipped.push(name);
				continue;
			}
			if (!dryRun) {
				targetHandler.addServer(name, entry);
			}
			synced.push(name);
		}

		if (prune) {
			for (const existingName of Object.keys(existing).sort()) {
				if (
					!excludeSet.has(existingName.toLowerCase()) &&
					!Object.hasOwn(sourceServers, existingName)
				) {
					if (!dryRun) {
						targetHandler.removeServer(existingName);
					}
					pruned.push(existingName);
				}
			}
		}

		targets.push({
			client: clientType,
			displayName: targetHandler.displayName,
			synced,
			skipped,
			pruned,
		});
	}

	return {
		from: options.from,
		sourceServerCount: sourceNames.length,
		dryRun,
		overwrite,
		prune,
		targets,
	};
}
