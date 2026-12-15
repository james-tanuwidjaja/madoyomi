/** CHANGELOG.md's section of a version: "" when it has no text, null when there is no "## X.Y.Z" heading. */
export function changelogSection(changelog: string, version: string): string | null;

/** GitHub's generated release notes as a part of the release text: "## " headings as "### ", trimmed; "" when empty. */
export function whatsChanged(generated: string): string;
