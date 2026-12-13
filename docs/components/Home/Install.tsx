"use client";

import React, { useId, useState } from "react";
import { InstallCommand } from "docs/components/Home/InstallCommand";
import { SectionIntro } from "docs/components/Home/SectionIntro";
import styles from "docs/components/Home/SectionIntro.module.css";

/** Clover's MCP server, by its tag, so it starts the newest release (Mat, 2026-12-13). */
const SERVER = "npx -y @nulib/clover@latest mcp";

/** Started over HTTP, for an app on the web, which reaches it through a tunnel. */
const OVER_HTTP = [SERVER, "--http 8787"];

/** Claude Desktop's settings, as `claude_desktop_config.json` lists a server. */
const DESKTOP_SETTINGS = `{
  "mcpServers": {
    "clover": {
      "command": "npx",
      "args": ["-y", "@nulib/clover@latest", "mcp"]
    }
  }
}`;

type App = {
  value: string;
  label: string;
  note: string;
  /** A command, in the pieces a line may break between. */
  command?: string[];
  /** Settings, as their file has them. */
  settings?: string;
  /** What the status says once it is copied. */
  copied: string;
};

/*
 * The ways in, each with its button and, for each app it is used in, what that app does
 * with Clover and how it is added (Mat, 2026-12-13: "make this section multi variance.
 * use cases should be installing (npm), claude, chat gpt.", then "account for chatgpt
 * codex as well. does this? claude should also account for all claude states include
 * claude code."): the package from npm, for a page in React or as web components; and
 * Clover's MCP server in Claude (Claude Code, Claude Desktop and Claude.ai) and in ChatGPT
 * (ChatGPT and Codex). An app on the web starts the server over HTTP, behind a tunnel.
 * `content/docs/agents.mdx` has each app's steps, and `packages/clover/mcp/README.md`
 * the server's.
 */
const WAYS: {
  value: string;
  label: string;
  cta: { href: string; label: string };
  apps: App[];
}[] = [
  {
    value: "npm",
    label: "npm",
    cta: { href: "/docs", label: "Get started" },
    apps: [
      {
        value: "npm",
        label: "npm",
        note: "Use it in React or as web components, and you’re up and running in seconds.",
        command: ["npm install @nulib/clover"],
        copied: "Copied the install command",
      },
    ],
  },
  {
    value: "claude",
    label: "Claude",
    cta: { href: "/docs/agents#in-claude", label: "Use with Claude" },
    apps: [
      {
        value: "claude-code",
        label: "Claude Code",
        note: "Add it to Claude Code, and it finds the parts your page needs and writes their code.",
        command: ["claude mcp add clover --", SERVER],
        copied: "Copied the command for Claude Code",
      },
      {
        value: "claude-desktop",
        label: "Claude Desktop",
        note: "Add it to Claude Desktop, and it shows IIIF content right in the conversation, opened where the answer is.",
        settings: DESKTOP_SETTINGS,
        copied: "Copied the settings for Claude Desktop",
      },
      {
        value: "claude-ai",
        label: "Claude.ai",
        note: "Start Clover’s server and connect Claude.ai to it, and it shows IIIF content right in the conversation.",
        command: OVER_HTTP,
        copied: "Copied the command that starts Clover’s server",
      },
    ],
  },
  {
    value: "chatgpt",
    label: "ChatGPT",
    cta: { href: "/docs/agents#in-chatgpt", label: "Use with ChatGPT" },
    apps: [
      {
        value: "chatgpt-app",
        label: "ChatGPT",
        note: "Start Clover’s server and connect ChatGPT to it, and it shows IIIF content right in the conversation.",
        command: OVER_HTTP,
        copied: "Copied the command that starts Clover’s server",
      },
      {
        value: "codex",
        label: "Codex",
        note: "Add it to Codex, and it finds the parts your page needs and writes their code.",
        command: ["codex mcp add clover --", SERVER],
        copied: "Copied the command for Codex",
      },
    ],
  },
];

/** One of a switch's choices, a native radio in its label, as `CodeSwitch` draws them. */
function Choice({
  name,
  value,
  label,
  checked,
  onChoose,
}: {
  name: string;
  value: string;
  label: string;
  checked: boolean;
  onChoose: () => void;
}) {
  return (
    <label
      className="code-switch-option"
      data-option={value}
      data-checked={checked ? "" : undefined}
    >
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChoose}
      />
      <span>{label}</span>
    </label>
  );
}

/*
 * Install, last in the stories' column, beside the held viewer. Its ways are a switch
 * under its title, worked and drawn as the docs' code switch is (`CodeSwitch.tsx`: native
 * radios, one stop in the tab order, the arrow keys moving between them, its frame with no
 * legend, the group named for assistive technology alone). Where a way is used in several
 * apps, a second switch beside it, drawn as an example's is (`ExampleSwitch`: a fieldset,
 * its legend, "App", set into its frame), picks the app. Both come before all they
 * change, the sentence, the button and the command, so those follow them to the keyboard
 * and a screen reader as on screen (WCAG 1.3.2, 2.4.3). It starts on npm, and keeps what
 * is chosen, each way's app too, for the visit only.
 */
export function Install() {
  const name = useId();
  const [chosen, choose] = useState(WAYS[0].value);
  const [apps, setApps] = useState<Record<string, string>>({});
  const way = WAYS.find((option) => option.value === chosen) ?? WAYS[0];
  const app =
    way.apps.find((option) => option.value === apps[way.value]) ?? way.apps[0];
  return (
    <SectionIntro
      title="Install is easy."
      choices={
        <div className={styles.choices}>
          <div
            className="code-switch-frame"
            role="radiogroup"
            aria-label="Install with"
          >
            <div className="code-switch">
              {WAYS.map((option) => (
                <Choice
                  key={option.value}
                  name={`${name}-way`}
                  value={option.value}
                  label={option.label}
                  checked={option.value === way.value}
                  onChoose={() => choose(option.value)}
                />
              ))}
            </div>
          </div>
          {way.apps.length > 1 && (
            <fieldset className="code-switch-frame">
              <legend className="code-switch-legend">App</legend>
              <div className="code-switch">
                {way.apps.map((option) => (
                  <Choice
                    key={option.value}
                    name={`${name}-${way.value}`}
                    value={option.value}
                    label={option.label}
                    checked={option.value === app.value}
                    onChoose={() =>
                      setApps((before) => ({
                        ...before,
                        [way.value]: option.value,
                      }))
                    }
                  />
                ))}
              </div>
            </fieldset>
          )}
        </div>
      }
      note={app.note}
      cta={{ ...way.cta, primary: true, section: "install" }}
      beside={
        <InstallCommand
          command={app.command}
          settings={app.settings}
          copied={app.copied}
        />
      }
    />
  );
}
