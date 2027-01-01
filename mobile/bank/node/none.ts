/** The parts of node only a computer has: named by the server's code, never used in the phone. */
const no = (): never => {
  throw new Error('Det går bara på datorn.')
}
export const networkInterfaces = () => ({})
export const homedir = () => '/'
export const fileURLToPath = no
export const execSync = no
