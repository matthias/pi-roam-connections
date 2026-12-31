// The apps behind an account at a service such as Executor, as names people and agents use for them.
import type { AppBehind } from "./contract.ts";

const bare = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "");

/** The app a name means: its own, or the only one it is a part of. */
export function findApp(name: string, apps: readonly AppBehind[]): AppBehind | undefined {
	const wanted = bare(name);
	if (wanted === "") return undefined;
	const exact = apps.find(({ id, title }) => bare(title) === wanted || bare(id) === wanted);
	if (exact) return exact;
	const near = wanted.length > 2 ? apps.filter(({ title }) => bare(title).includes(wanted)) : [];
	return near.length === 1 ? near[0] : undefined;
}
