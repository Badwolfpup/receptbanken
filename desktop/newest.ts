/**
 * Always the newest (2026-12-29, the user: the box came back straight after "Starta om"). A version
 * already fetched does not end the looking: a later one takes its place, and pressing the button
 * looks once more. Nothing has to be installed in turn. Apart from updates.ts so it can be tried.
 */
import type { UpdateInfo, UpdateManager, VelopackAsset } from 'velopack'

export type Source = Pick<UpdateManager, 'checkForUpdatesAsync' | 'downloadUpdateAsync' | 'waitExitThenApplyUpdate'>

export class Newest {
  next: VelopackAsset | null = null
  private source: Source | null = null
  private looking: Promise<void> | null = null

  /** `open` throws where the program was not installed (started straight from a folder). */
  constructor(
    private readonly open: () => Source,
    private readonly ready: (version: string) => void,
  ) {}

  /** One at a time: asked again meanwhile, it is the same look. */
  look(): Promise<void> {
    return (this.looking ??= this.fetch().finally(() => (this.looking = null)))
  }

  private async fetch(): Promise<void> {
    try {
      this.source ??= this.open()
      const found: UpdateInfo | null = await this.source.checkForUpdatesAsync()
      if (!found || found.TargetFullRelease.Version === this.next?.Version) return
      await this.source.downloadUpdateAsync(found)
      this.next = found.TargetFullRelease
      this.ready(this.next.Version)
    } catch (error) {
      // No network, or the folder is being written: the program works as it is, and it looks again.
      console.warn('Uppdatering:', (error as Error).message)
    }
  }

  /** The newest there is, put in place once the program has closed; what is fetched already if looking takes too long. */
  async apply(patience: number): Promise<boolean> {
    if (!this.next) return false
    let timer: NodeJS.Timeout | undefined
    await Promise.race([this.look(), new Promise<void>((done) => (timer = setTimeout(done, patience)))])
    clearTimeout(timer)
    this.source!.waitExitThenApplyUpdate(this.next, true, true)
    return true
  }
}
