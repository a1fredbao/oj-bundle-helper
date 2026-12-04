/** biome-ignore-all lint/correctness/noUnusedVariables: make up for the lack of related .d.ts */
interface EmscriptenModule {
	locateFile?: (path: string, scriptDirectory: string) => string;
}
