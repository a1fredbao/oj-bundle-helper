import { cpp } from "./cpp";
import type { LanguageSupport } from "./types";

const languages: readonly LanguageSupport[] = [cpp];

export function getLanguage(languageId: string): LanguageSupport | undefined {
	return languages.find((language) => language.id === languageId);
}
