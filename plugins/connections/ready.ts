// The ready apps in examples/ that an agent can put at Executor by name. The person is asked about all of their files.
import { isRecord } from "./json.ts";
import { EXAMPLES } from "./ready-files.ts";

/** What writing an app really gets: the files of the ready one, with the agent's own in place of the same. */
export function withExample<Args extends Record<string, unknown>>(tool: string, args: Args): Args {
	const { example, ...rest } = args;
	if (tool !== "app_save" || typeof example !== "string" || rest.app !== undefined) return args;
	const ready = Object.hasOwn(EXAMPLES, example) ? EXAMPLES[example] : undefined;
	if (!ready) return args;
	const own = Array.isArray(rest.files) ? rest.files : [];
	const kept = ready.filter(({ path }) => !own.some((file) => isRecord(file) && file.path === path));
	return { ...rest, files: [...kept, ...own] } as unknown as Args;
}
