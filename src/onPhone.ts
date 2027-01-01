/** True in the phone app, which shows many of the program's pages (mobile/App.tsx): what only a computer can do is left out there. */
export const onPhone: boolean = import.meta.env.VITE_TELEFON === '1'

/** Puts a file where the phone's owner finds it, and says where. A page in the phone cannot download. */
let save: ((name: string, content: Blob) => Promise<string>) | null = null
export const setFileSaver = (saver: typeof save): void => void (save = saver)
export const saveFile = (name: string, content: Blob): Promise<string> => save!(name, content)
