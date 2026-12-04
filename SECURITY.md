# Security policy

## Report a problem
Do not open a public issue for a security problem. Use the repository's private security advisory form ("Report a vulnerability" on the Security tab). If the form is not available, contact the maintainers privately and wait for a reply before you share details.

Include:
- what the problem is and what an attacker could do with it,
- the steps to reproduce it,
- the version of DivBelt and of Windows.

We reply within seven days and tell you what we will do.

## What we treat as a security problem
- Code from a website, a build link, a file or the game reaching the app's main process.
- A way for a plugin page or a fetched page to read files, run programs or call the app's internal channels.
- Leaks of the GGG sign-in token or of data from your account.
- Anything that makes the app act in the game without a key press.
- A way for a Claude tool call to reach game input, the clipboard, the screen or the account, or a way for another program to use the Claude pipe without the token.

## How the app protects you
- Pages run with context isolation and without Node access. They reach the main process only through typed channels.
- The GGG sign-in uses OAuth with PKCE. The token is encrypted with Windows data protection and never leaves your computer except to GGG.
- Crash reports stay on your computer. Nothing is uploaded.
- Build codes, craft files and backups are parsed as data. The app never runs code from them.
- Claude access is off until you turn it on. Claude reaches the app through a named pipe on this computer, with a token that changes each time the app starts. No network port opens.
- A Claude tool call cannot send input to the game, read the clipboard or the screen, open links or dialogs, or use your Path of Exile account. It writes to the clipboard only through the chat reply tool, and only while you allow it. Text from other people reaches Claude marked as data.

## Supported versions
Only the latest release gets security fixes.
