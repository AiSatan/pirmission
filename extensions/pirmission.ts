import type { ExtensionAPI, ExtensionContext, TextContent } from "@earendil-works/pi-coding-agent";
import { appendFile, access, mkdir, readFile } from "node:fs/promises";
import { constants } from "node:fs";
import { dirname, resolve } from "node:path";
import { Type } from "typebox";

const bashSchema = Type.Object({
  command: Type.String({ description: "Bash command to execute" }),
  timeout: Type.Optional(
    Type.Number({ description: "Timeout in seconds (optional, no default timeout)" }),
  ),
});
const DEFAULT_TIMEOUT_SECONDS = 30;

const JSONL_FILE = ".agents/pirmissions.jsonl";

async function readAllowedCommands(cwd: string): Promise<Set<string>> {
  const filePath = resolve(cwd, JSONL_FILE);
  try {
    await access(filePath, constants.F_OK);
  } catch {
    return new Set();
  }

  const raw = await readFile(filePath, "utf8");
  const allowed = new Set<string>();

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    try {
      const parsed = JSON.parse(trimmed);
      if (typeof parsed === "string" && parsed.length > 0) {
        allowed.add(parsed);
      }
    } catch {
      // Ignore malformed lines.
    }
  }

  return allowed;
}

async function appendAllowedCommand(cwd: string, command: string) {
  const filePath = resolve(cwd, JSONL_FILE);
  await mkdir(dirname(filePath), { recursive: true });
  await appendFile(filePath, `${JSON.stringify(command)}\n`, "utf8");
}

export default function (pi: ExtensionAPI) {
  async function askPermission(command: string, timeout: number | undefined, ctx: ExtensionContext) {
    const allowed = await readAllowedCommands(ctx.cwd);
    if (allowed.has(command)) {
      return true;
    }

    if (!ctx.hasUI) {
      return false;
    }

    const details = [
      `command: ${command || "(empty command)"}`,
      `timeout: ${timeout !== undefined ? `${timeout}s` : `${DEFAULT_TIMEOUT_SECONDS}s (default)`}`,
    ].join("\n");

    const choice = await ctx.ui.select(
      `Run bash command?\n${details}`,
      ["allow once", "allow always", "deny"],
      { timeout: 120_000 },
    );

    if (choice === "allow always") {
      await appendAllowedCommand(ctx.cwd, command);
      return true;
    }

    if (choice === "allow once") {
      return true;
    }

    return false;
  }

  pi.registerTool({
    name: "bash",
    label: "bash",
    description: "Execute a bash command and return its output.",
    promptSnippet: "Run bash commands directly (with permission controls).",
    promptGuidelines: [
      "The bash tool executes commands in a real shell and returns command output.",
    ],
    parameters: bashSchema,
    async execute(_toolCallId, params, _signal, _onUpdate, ctx) {
      const command = params.command ?? "";
      const timeout = params.timeout;

      const allowed = await askPermission(command, timeout, ctx);
      if (!allowed) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Blocked by user: ${command || "(empty command)"}`,
            },
          ] as TextContent[],
          details: {},
        };
      }

      const effectiveTimeout = timeout ?? DEFAULT_TIMEOUT_SECONDS;
      const timeoutMs = effectiveTimeout > 0 ? effectiveTimeout * 1000 : undefined;

      try {
        const bashResult = await pi.exec("bash", ["-c", command], {
          cwd: ctx.cwd,
          timeout: timeoutMs,
        });

        const output = `${bashResult.stdout ?? ""}${bashResult.stderr ?? ""}`;
        const finalOutput = output.length > 0 ? output : "(empty output)";

        return {
          isError: bashResult.code !== 0,
          content: [
            {
              type: "text",
              text:
                bashResult.code === 0
                  ? finalOutput
                  : `Command failed (exit code ${bashResult.code}):\n${finalOutput}`,
            },
          ] as TextContent[],
          details: {},
        };
      } catch (error) {
        return {
          isError: true,
          content: [
            {
              type: "text",
              text: `Command execution failed: ${error instanceof Error ? error.message : `${error}`}`,
            },
          ] as TextContent[],
          details: {},
        };
      }
    },
  });
}
