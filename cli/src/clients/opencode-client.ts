import fs from "node:fs";
import path from "node:path";
import type { ClientHandler, ClientType, ServerEntry } from "./types.js";

interface OpenCodeMcpEntry {
	type?: string;
	command?: string[];
	environment?: Record<string, string>;
	url?: string;
	enabled?: boolean;
}

/**
 * OpenCode client handler.
 * Config: ~/.config/opencode/opencode.json
 * Format: { "mcp": { [name]: { type: "local", command: [...], enabled: true, environment?: {...} } } }
 */
export class OpenCodeClient implements ClientHandler {
	readonly type: ClientType = "opencode";
	readonly displayName = "OpenCode";

	private getConfigPath(): string {
		const home = process.env["HOME"] || process.env["USERPROFILE"] || "~";
		return path.join(home, ".config", "opencode", "opencode.json");
	}

	isInstalled(): boolean {
		return fs.existsSync(this.getConfigPath());
	}

	private readRaw(): Record<string, unknown> {
		const configPath = this.getConfigPath();
		if (!fs.existsSync(configPath)) return {};
		try {
			const parsed = JSON.parse(fs.readFileSync(configPath, "utf-8"));
			return typeof parsed === "object" && parsed !== null
				? (parsed as Record<string, unknown>)
				: {};
		} catch {
			return {};
		}
	}

	private writeRaw(raw: Record<string, unknown>): void {
		const configPath = this.getConfigPath();
		fs.mkdirSync(path.dirname(configPath), { recursive: true });
		const tmpPath = `${configPath}.tmp`;
		fs.writeFileSync(tmpPath, JSON.stringify(raw, null, 2), "utf-8");
		try {
			fs.renameSync(tmpPath, configPath);
		} catch {
			fs.copyFileSync(tmpPath, configPath);
			fs.unlinkSync(tmpPath);
		}
	}

	addServer(name: string, entry: ServerEntry): void {
		if (name === "__proto__" || name === "constructor" || name === "prototype") {
			throw new Error(`Invalid server name: "${name}"`);
		}
		const raw = this.readRaw();
		const existingMcp =
			typeof raw["mcp"] === "object" && raw["mcp"] !== null
				? (raw["mcp"] as Record<string, OpenCodeMcpEntry>)
				: {};
		const existingEnabled = existingMcp[name]?.enabled;
		const enabled = existingEnabled !== undefined ? existingEnabled : true;

		let nextEntry: OpenCodeMcpEntry;
		if (entry.url && !entry.command) {
			nextEntry = { type: "remote", url: entry.url, enabled };
		} else if (entry.command) {
			nextEntry = {
				type: "local",
				command: [entry.command, ...(entry.args ?? [])],
				enabled,
				...(entry.env && Object.keys(entry.env).length > 0 ? { environment: entry.env } : {}),
			};
		} else {
			throw new Error(`Server "${name}" requires a command or url`);
		}

		raw["mcp"] = { ...existingMcp, [name]: nextEntry };
		this.writeRaw(raw);
	}

	removeServer(name: string): void {
		const raw = this.readRaw();
		if (typeof raw["mcp"] !== "object" || raw["mcp"] === null) return;
		const mcp = { ...(raw["mcp"] as Record<string, OpenCodeMcpEntry>) };
		delete mcp[name];
		raw["mcp"] = mcp;
		this.writeRaw(raw);
	}

	listServers(): Record<string, ServerEntry> {
		const raw = this.readRaw();
		if (typeof raw["mcp"] !== "object" || raw["mcp"] === null) return {};
		const mcp = raw["mcp"] as Record<string, OpenCodeMcpEntry>;
		const servers: Record<string, ServerEntry> = {};
		for (const [name, item] of Object.entries(mcp)) {
			if (!item || typeof item !== "object") continue;
			if (Array.isArray(item.command) && item.command.length > 0) {
				servers[name] = {
					command: item.command[0],
					args: item.command.slice(1),
					...(item.environment ? { env: item.environment } : {}),
				};
			} else if (item.url) {
				servers[name] = { type: "http", url: item.url };
			}
		}
		return servers;
	}
}
