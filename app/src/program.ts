type File = { name: string; text: string }
/** The Windows program puts this in the page; in a browser it is missing. */
export const program = (window as { program?: {
  version: string; openFile(): Promise<File | null>; saveFile(name: string, text: string): Promise<boolean>; onFile(f: (file: File) => void): void
  colors(back: string, ink: string): void; zoom(way: number): void; fullScreen(): void; quit(): void; checkUpdate(): Promise<string>
  outside(url: string): void; waiting(): Promise<string | null>; onSignedIn(f: (query: string) => void): void; onUpdate(f: () => void): void; restart(): void
} }).program
/** The website's address, which links made inside the program must use. */
export const SITE = 'https://lotusweft.com/'
export const SETUP = 'https://github.com/GeddyLifeson/Brewer-s-Web/releases/latest/download/Lotusweft-Setup.exe'
