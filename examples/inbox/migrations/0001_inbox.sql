CREATE TABLE notes (
	mailbox TEXT NOT NULL,
	thread TEXT NOT NULL,
	text TEXT NOT NULL,
	PRIMARY KEY (mailbox, thread)
);
CREATE TABLE outbox (
	id TEXT PRIMARY KEY NOT NULL,
	mailbox TEXT NOT NULL,
	recipient TEXT NOT NULL,
	subject TEXT NOT NULL,
	text TEXT NOT NULL,
	thread TEXT NOT NULL,
	answers TEXT NOT NULL,
	state TEXT NOT NULL
);
