import { describe, expect, it } from "vitest";
import { HTTP_FLAG, readArgs, readCommand, USAGE } from "./cli";
import { ALLOW_FLAG } from "./guard";

describe("what the ready server is started with", () => {
  it("serves, reading the public web alone, given nothing", () => {
    expect(readArgs([])).toEqual({ run: "serve", allow: [] });
  });

  it("takes each origin to read besides, as an origin", () => {
    expect(
      readArgs([
        ALLOW_FLAG,
        "http://localhost:3000/",
        `${ALLOW_FLAG}=https://dev.example.org`,
      ]),
    ).toEqual({
      run: "serve",
      allow: ["http://localhost:3000", "https://dev.example.org"],
    });
  });

  it("serves over HTTP on the port given, in either form", () => {
    expect(readArgs([HTTP_FLAG, "8787"])).toEqual({
      run: "serve",
      allow: [],
      http: 8787,
    });
    expect(
      readArgs([`${HTTP_FLAG}=0`, ALLOW_FLAG, "http://localhost:3000"]),
    ).toEqual({ run: "serve", allow: ["http://localhost:3000"], http: 0 });
    expect(readArgs([])).not.toHaveProperty("http");
  });

  it("shows its help or its version where asked, whatever else is given", () => {
    for (const flag of ["-h", "--help"])
      expect(readArgs([ALLOW_FLAG, "http://localhost:3000", flag])).toEqual({
        run: "help",
      });
    for (const flag of ["-v", "--version"])
      expect(readArgs([flag])).toEqual({ run: "version" });
  });

  it("says what it cannot read, in a sentence", () => {
    expect(() => readArgs([ALLOW_FLAG])).toThrow(
      `${ALLOW_FLAG} takes an origin after it.`,
    );
    expect(() => readArgs([ALLOW_FLAG, "localhost:3000"])).toThrow(
      /takes an origin, a scheme, a host and a port/,
    );
    expect(() =>
      readArgs([`${ALLOW_FLAG}=http://localhost:3000/docs`]),
    ).toThrow(/not "http:\/\/localhost:3000\/docs"/);
    expect(() => readArgs(["--allow-all"])).toThrow(
      '"--allow-all" is not an option of clover mcp.',
    );
    expect(() => readArgs(["http://localhost:3000"])).toThrow(
      /is not an option of clover mcp/,
    );
    expect(() => readArgs([HTTP_FLAG])).toThrow(
      `${HTTP_FLAG} takes a port after it.`,
    );
    for (const port of ["eighty", "-1", "65536", "8787.5", ""])
      expect(() => readArgs([`${HTTP_FLAG}=${port}`]), port).toThrow(
        `${HTTP_FLAG} takes a port, a whole number from 0 to 65535: not "${port}".`,
      );
  });

  it("says in its help how an agent starts it, and each option", () => {
    expect(USAGE).toMatch(/^Usage: clover mcp /);
    // By the release's tag: named alone, npx would run a project's own Clover, which
    // before 4.15 has no command.
    expect(USAGE).toContain(
      "claude mcp add clover -- npx -y @nulib/clover@latest mcp",
    );
    expect(USAGE).toContain(
      "codex mcp add clover -- npx -y @nulib/clover@latest mcp",
    );
    for (const option of [ALLOW_FLAG, HTTP_FLAG, "--help", "--version"])
      expect(USAGE).toContain(option);
  });
});

describe("the command `@nulib/clover` gives, clover", () => {
  it("starts the server by its one command, mcp, with that command's options", () => {
    expect(readCommand(["mcp"])).toEqual({ run: "serve", allow: [] });
    expect(
      readCommand([
        "mcp",
        HTTP_FLAG,
        "8787",
        ALLOW_FLAG,
        "http://localhost:3000",
      ]),
    ).toEqual({ run: "serve", allow: ["http://localhost:3000"], http: 8787 });
  });

  it("shows its help or its version, before the command or after it", () => {
    for (const args of [["-h"], ["--help"], ["mcp", "--help"]])
      expect(readCommand(args)).toEqual({ run: "help" });
    for (const args of [["-v"], ["--version"], ["mcp", "-v"]])
      expect(readCommand(args)).toEqual({ run: "version" });
  });

  it("says, in a sentence, that it takes mcp, given no command or another", () => {
    expect(() => readCommand([])).toThrow(
      "clover takes a command: clover mcp.",
    );
    expect(() => readCommand(["serve"])).toThrow(
      'clover has one command, mcp: not "serve".',
    );
    expect(() => readCommand([HTTP_FLAG, "8787"])).toThrow(
      `clover has one command, mcp: not "${HTTP_FLAG}".`,
    );
  });
});
