/** The Windows program puts this in the page; in a browser it is missing. */
export const program = (window as { program?: { outside(url: string): void; waiting(): Promise<string | null>; onSignedIn(f: (query: string) => void): void; onUpdate(f: () => void): void; restart(): void } }).program
/** The website's address, which links made inside the program must use. */
export const SITE = 'https://geddylifeson.github.io/Brewer-s-Web/'
export const SETUP = 'https://github.com/GeddyLifeson/Brewer-s-Web/releases/latest/download/Lotusweft-Setup.exe'
