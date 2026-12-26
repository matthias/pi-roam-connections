// Why a sign-in didn't work, as a word the page says in the person's language.
export const SIGN_IN_PROBLEMS = [
	"wrongClient",
	"notAClient",
	"wrongType",
	"unfinished",
	"unticked",
	"untickedSend",
	"notAllowed",
	"badAddress",
	"notAKey",
	"otherAccount",
	"noAddress",
	"stopped",
] as const;
export type SignInProblemKey = (typeof SIGN_IN_PROBLEMS)[number];

export const signInProblemOf = (text: string): SignInProblemKey =>
	SIGN_IN_PROBLEMS.find((key) => key === text) ?? "unfinished";
