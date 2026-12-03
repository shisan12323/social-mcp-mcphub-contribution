import path from "node:path";
import { BaseClientHandler } from "./base-client-handler.js";
import type { ClientType } from "./types.js";

/**
 * Roo Code client handler.
 * Config: <AppData>/Code/User/globalStorage/rooveterinaryinc.roo-cline/settings/mcp_settings.json
 * Root key: mcpServers
 */
export class RooCodeClient extends BaseClientHandler {
	readonly type: ClientType = "roo-code";
	readonly displayName = "Roo Code";

	protected getConfigPath(): string {
		const home = process.env["HOME"] || process.env["USERPROFILE"] || "~";
		let base: string;
		if (process.platform === "win32") {
			base = process.env["APPDATA"] || path.join(home, "AppData", "Roaming");
		} else if (process.platform === "darwin") {
			base = path.join(home, "Library", "Application Support");
		} else {
			base = process.env["XDG_CONFIG_HOME"] || path.join(home, ".config");
		}
		return path.join(
			base,
			"Code",
			"User",
			"globalStorage",
			"rooveterinaryinc.roo-cline",
			"settings",
			"mcp_settings.json",
		);
	}

	protected getRootKey(): string {
		return "mcpServers";
	}
}
