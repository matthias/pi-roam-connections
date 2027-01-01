// Code in a card: colored by its language, in a box of limited height that says how long it is, and large in a dialog.
// Several files stand as a list, and beside a tree of their folders in the dialog. All of it is there either way.
import { CodeSnippet, Collapsible, CopyButton, FileTree, IconButton, Modal } from "@earendil-works/elanor-react";
import {
	CloseIcon,
	CodeText,
	codeLanguage,
	ExpandMoreIcon,
	OpenInFullIcon,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { CommandScopeProvider, useOverlayCommandScope } from "@earendil-works/pi-roam/v1/web/kit";
import { useMemo, useState } from "react";
import { messages } from "../messages.ts";
import { visible } from "../pack.ts";
import styles from "./styles.module.css";

/** `path`: `""` for code that is no file. `language`: where the file's name doesn't say it. */
export interface CodeFile {
	readonly path: string;
	readonly text: string;
	readonly language?: string | undefined;
}

const LANGUAGES: Readonly<Record<string, string>> = {
	bash: "Bash",
	javascript: "JavaScript",
	json: "JSON",
	markdown: "Markdown",
	python: "Python",
	sql: "SQL",
	typescript: "TypeScript",
};
/** Endings that are a language's short name. */
const SHORT: Readonly<Record<string, string>> = {
	js: "javascript",
	jsx: "javascript",
	md: "markdown",
	py: "python",
	sh: "bash",
	ts: "typescript",
	tsx: "typescript",
};
const languageOf = ({ language, path }: CodeFile) => language ?? codeLanguage(path);
const linesIn = (text: string) => text.replace(/\n$/, "").split("\n").length;

function useCodeTexts() {
	const { t } = useMessages(messages);
	const kindOf = (file: CodeFile) => {
		const language = languageOf(file) ?? "";
		return LANGUAGES[SHORT[language] ?? language] ?? t("code");
	};
	const nameOf = (file: CodeFile) => visible(file.path) || kindOf(file);
	const long = (text: string) => t("codeLines", linesIn(text));
	return { kindOf, long, nameOf, t };
}

/** One file or piece of code. `onLarge`: for one of several, which open together and whose names are there already. */
export function Code({ onLarge, ...file }: CodeFile & { readonly onLarge?: (() => void) | undefined }) {
	const { kindOf, long, nameOf, t } = useCodeTexts();
	const [large, setLarge] = useState(false);
	const text = useMemo(() => visible(file.text), [file.text]);
	return (
		<>
			<CodeSnippet
				actions={
					<>
						<CopyButton aria-label={t("copy")} value={text} />
						<IconButton
							aria-label={t("codeLarge")}
							density="compact"
							hierarchy="tertiary"
							onClick={onLarge ?? (() => setLarge(true))}
							title={t("codeLarge")}
						>
							<OpenInFullIcon />
						</IconButton>
					</>
				}
				className={styles.codeBox}
				languageName={onLarge ? kindOf(file) : `${nameOf(file)} · ${long(text)}`}
			>
				<CodeText code={text} language={languageOf(file)} />
			</CodeSnippet>
			{large ? <Large files={[file]} onClose={() => setLarge(false)} /> : null}
		</>
	);
}

/** Several files: each under its name, the first one open. */
export function CodeFiles({ files }: { readonly files: readonly CodeFile[] }) {
	const { long, nameOf, t } = useCodeTexts();
	const [large, setLarge] = useState<number>();
	const [only, ...more] = files;
	if (only && more.length === 0) return <Code {...only} />;
	return (
		<>
			<ul className={styles.things}>
				{files.map((file, at) => (
					// biome-ignore lint/suspicious/noArrayIndexKey: what a call passes on never changes
					<li key={at}>
						<Collapsible.Root defaultOpen={at === 0}>
							<Collapsible.Trigger className={styles.thing}>
								<span className={styles.thingName}>{nameOf(file)}</span>
								<span className={styles.codeLong}>{long(file.text)}</span>
								<ExpandMoreIcon />
							</Collapsible.Trigger>
							<Collapsible.Panel className={styles.thingOpen}>
								<div>
									<Code {...file} onLarge={() => setLarge(at)} />
								</div>
							</Collapsible.Panel>
						</Collapsible.Root>
					</li>
				))}
			</ul>
			<button className={styles.textButton} onClick={() => setLarge(0)} type="button">
				{t("codeAll", files.length)}
			</button>
			{large === undefined ? null : <Large files={files} first={large} onClose={() => setLarge(undefined)} />}
		</>
	);
}

interface Node {
	readonly id: string;
	readonly name: string;
	readonly children?: Node[];
}
/** The files in their folders, folders first. Two files of the same name are two rows. */
export function treeOf(files: readonly CodeFile[]): { readonly folders: string[]; readonly nodes: Node[] } {
	const nodes: Node[] = [];
	const folders = new Map<string, Node[]>([["", nodes]]);
	for (const [at, { path }] of files.entries()) {
		const names = path.split("/").filter(Boolean);
		const name = names.pop() ?? path;
		let here = nodes;
		let way = "";
		for (const folder of names) {
			way += `${folder}/`;
			let inner = folders.get(way);
			if (!inner) {
				inner = [];
				folders.set(way, inner);
				here.push({ id: way, name: visible(folder), children: inner });
			}
			here = inner;
		}
		here.push({ id: `#${at}`, name: visible(name) });
	}
	for (const all of folders.values())
		all.sort((a, b) => Number(b.children !== undefined) - Number(a.children !== undefined));
	return { folders: [...folders.keys()].filter(Boolean), nodes };
}

/** The dialog: one file in full, and the tree beside it when there are several. */
function Large({
	files,
	first = 0,
	onClose,
}: {
	readonly files: readonly CodeFile[];
	readonly first?: number;
	readonly onClose: () => void;
}) {
	const { long, nameOf, t } = useCodeTexts();
	const [at, setAt] = useState(first);
	const scope = useOverlayCommandScope();
	const tree = useMemo(() => treeOf(files), [files]);
	const file = files[at]!;
	const text = useMemo(() => visible(file.text), [file.text]);
	return (
		<Modal.Root onOpenChange={(open) => (open ? undefined : onClose())} open>
			<Modal.Portal>
				<Modal.Backdrop variant="blur" />
				<Modal.Viewport className={styles.codeViewport}>
					<Modal.Popup
						className={styles.codeModal}
						data-several={files.length > 1 ? "" : undefined}
						ref={scope.ref}
					>
						<CommandScopeProvider scope={scope}>
							<header className={styles.codeHead}>
								<Modal.Title className={styles.codeTitle}>{nameOf(file)}</Modal.Title>
								<span className={styles.codeLong}>{long(text)}</span>
								<CopyButton aria-label={t("copy")} density="default" key={at} value={text} />
								<Modal.Close
									render={<IconButton aria-label={t("codeClose")} density="default" hierarchy="tertiary" />}
								>
									<CloseIcon />
								</Modal.Close>
							</header>
							{files.length > 1 ? (
								<nav aria-label={t("codeFiles")} className={styles.codeTree}>
									<FileTree.Root
										aria-label={t("codeFiles")}
										currentId={`#${at}`}
										defaultExpanded={tree.folders}
										items={tree.nodes}
									>
										{({ isFolder, node }) => (
											<FileTree.Item onClick={isFolder ? undefined : () => setAt(Number(node.id.slice(1)))}>
												<FileTree.ItemIcon />
												<FileTree.ItemLabel>{node.name}</FileTree.ItemLabel>
											</FileTree.Item>
										)}
									</FileTree.Root>
								</nav>
							) : null}
							{/* biome-ignore lint/a11y/noNoninteractiveTabindex: keys scroll it */}
							<pre className={styles.codeWhole} key={at} tabIndex={0}>
								<CodeText code={text} language={languageOf(file)} />
							</pre>
						</CommandScopeProvider>
					</Modal.Popup>
				</Modal.Viewport>
			</Modal.Portal>
		</Modal.Root>
	);
}
