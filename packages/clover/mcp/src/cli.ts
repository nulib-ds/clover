/*
 * What the ready server is started with, read from the command line: the command
 * `@nulib/clover` gives a project, `clover`, its one command, `mcp`, and that command's
 * options. Kept apart from `bin.ts`, which serves as it is loaded, so a test reads these
 * as they are.
 */
import { ALLOW_FLAG, NPX_START, originOf } from "./guard";

/** The command `@nulib/clover` gives a project (its `bin`). */
export const COMMAND = "clover";

/** Its one command, the server: `clover mcp`. */
export const MCP_COMMAND = "mcp";

/** The option that serves over HTTP, on a port, in place of standard input and output. */
export const HTTP_FLAG = "--http";

export const USAGE = `Usage: ${COMMAND} ${MCP_COMMAND} [${ALLOW_FLAG} <origin>]... [${HTTP_FLAG} <port>]

Clover's agent tools, as an MCP server over standard input and output: the parts for
what a page needs or a IIIF resource has, a layout checked and written as code, in React
or as web components, and IIIF content shown in the conversation, in Clover's Viewer or
a layout, where the host shows MCP Apps. An agent starts it:

  claude mcp add clover -- ${NPX_START}
  codex mcp add clover -- ${NPX_START}

Options:
  ${ALLOW_FLAG} <origin>  Read IIIF resources from this origin too, as it is: a
                           development server's (http://localhost:3000). Give it again
                           for another. Without it, only the public web is read.
  ${HTTP_FLAG} <port>            Serve over HTTP instead, on this computer alone, at an
                           address with a secret path, which it prints: for a host
                           that reaches servers on the web, as ChatGPT does, through a
                           tunnel to the port. 0 takes any port that is free.
  -h, --help               Show this help.
  -v, --version            Show the version.
`;

export type Started =
  | { run: "serve"; allow: string[]; http?: number }
  | { run: "help" }
  | { run: "version" };

/** A port, as a command line gives one; one it cannot read is thrown, as a sentence. */
const portOf = (value: string): number => {
  if (!/^\d{1,5}$/.test(value) || Number(value) > 65535)
    throw new Error(
      `${HTTP_FLAG} takes a port, a whole number from 0 to 65535: not "${value}".`,
    );
  return Number(value);
};

/**
 * The command a command line gives `clover`, then its options; one it cannot read is
 * thrown, as a sentence.
 */
export const readCommand = (args: readonly string[]): Started => {
  const [command, ...options] = args;
  if (command === "-h" || command === "--help") return { run: "help" };
  if (command === "-v" || command === "--version") return { run: "version" };
  if (command === MCP_COMMAND) return readArgs(options);
  throw new Error(
    command === undefined
      ? `${COMMAND} takes a command: ${COMMAND} ${MCP_COMMAND}.`
      : `${COMMAND} has one command, ${MCP_COMMAND}: not "${command}".`,
  );
};

/** The options `clover mcp` is given; one it cannot read is thrown, as a sentence. */
export const readArgs = (args: readonly string[]): Started => {
  const allow: string[] = [];
  let http: number | undefined;
  for (let at = 0; at < args.length; at += 1) {
    const arg = args[at];
    if (arg === "-h" || arg === "--help") return { run: "help" };
    if (arg === "-v" || arg === "--version") return { run: "version" };
    if (arg === ALLOW_FLAG) {
      const value = args[(at += 1)];
      if (value === undefined)
        throw new Error(`${ALLOW_FLAG} takes an origin after it.`);
      allow.push(originOf(value));
    } else if (arg.startsWith(`${ALLOW_FLAG}=`)) {
      allow.push(originOf(arg.slice(ALLOW_FLAG.length + 1)));
    } else if (arg === HTTP_FLAG) {
      const value = args[(at += 1)];
      if (value === undefined)
        throw new Error(`${HTTP_FLAG} takes a port after it.`);
      http = portOf(value);
    } else if (arg.startsWith(`${HTTP_FLAG}=`)) {
      http = portOf(arg.slice(HTTP_FLAG.length + 1));
    } else {
      throw new Error(
        `"${arg}" is not an option of ${COMMAND} ${MCP_COMMAND}.`,
      );
    }
  }
  return http === undefined
    ? { run: "serve", allow }
    : { run: "serve", allow, http };
};
