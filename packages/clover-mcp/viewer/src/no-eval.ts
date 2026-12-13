/*
 * First of the app's imports, before anything that makes a zod schema: zod tries
 * `new Function` once, as its first object schema is made, to learn whether it may compile
 * its checks, and under a host's policy that is a refusal the host sees. The MCP Apps SDK
 * makes its schemas as it loads, and tells zod not to compile only later, in the app's
 * constructor, so the app says it here.
 */
import { config } from "zod";

config({ jitless: true });
