import type PomodoroTimerPlugin from 'main'
import { Notice, TFile, normalizePath } from 'obsidian'

export type ActionDef = {
    id: string
    label: string
    pauses: number[]
}

export type ActionSet = {
    cycleLength: number
    actions: Record<string, ActionDef>
}

const EMPTY_SET: ActionSet = { cycleLength: 16, actions: {} }

export default class ActionStore {
    private plugin: PomodoroTimerPlugin

    constructor(plugin: PomodoroTimerPlugin) {
        this.plugin = plugin
    }

    private folderPath(): string {
        const folder = this.plugin.getSettings().actionsFolder || 'Pomodoro'
        return normalizePath(folder)
    }

    private filePath(): string {
        return normalizePath(`${this.folderPath()}/actions.json`)
    }

    private async ensureFolder() {
        const path = this.folderPath()
        if (!this.plugin.app.vault.getAbstractFileByPath(path)) {
            try {
                await this.plugin.app.vault.createFolder(path)
            } catch (e) {
                // folder may already exist due to a race — ignore
            }
        }
    }

    public async load(): Promise<ActionSet> {
        await this.ensureFolder()
        const path = this.filePath()
        const file = this.plugin.app.vault.getAbstractFileByPath(path)

        if (!file) {
            try {
                await this.plugin.app.vault.create(
                    path,
                    JSON.stringify(EMPTY_SET, null, 2),
                )
                new Notice(
                    `Pomodoro actions: définissez vos actions dans ${path}`,
                )
            } catch (e) {
                // ignore — degrade to empty set
            }
            return { ...EMPTY_SET, actions: {} }
        }

        if (!(file instanceof TFile)) {
            return { ...EMPTY_SET, actions: {} }
        }

        let raw: string
        try {
            raw = await this.plugin.app.vault.read(file)
        } catch (e) {
            new Notice('Pomodoro actions: impossible de lire actions.json')
            return { ...EMPTY_SET, actions: {} }
        }
        return this.parse(raw)
    }

    private parse(raw: string): ActionSet {
        let data: any
        try {
            data = JSON.parse(raw)
        } catch (e) {
            new Notice('Pomodoro actions: actions.json invalide (JSON)')
            return { ...EMPTY_SET, actions: {} }
        }
        if (!data || typeof data !== 'object') {
            new Notice('Pomodoro actions: actions.json invalide')
            return { ...EMPTY_SET, actions: {} }
        }

        let cycleLength = 16
        if (typeof data.cycleLength === 'number' && data.cycleLength >= 1) {
            cycleLength = Math.floor(data.cycleLength)
        }

        const actions: Record<string, ActionDef> = {}
        if (data.actions && typeof data.actions === 'object') {
            for (const id of Object.keys(data.actions)) {
                const entry = data.actions[id]
                if (!entry || typeof entry.label !== 'string' || !entry.label) {
                    console.warn(
                        `pomodoro-actions: action "${id}" sans label, ignorée`,
                    )
                    continue
                }
                const pauses: number[] = Array.isArray(entry.pauses)
                    ? entry.pauses.filter(
                          (n: any) =>
                              typeof n === 'number' &&
                              Number.isInteger(n) &&
                              n >= 1 &&
                              n <= cycleLength,
                      )
                    : []
                actions[id] = { id, label: entry.label, pauses }
            }
        }

        return { cycleLength, actions }
    }

    public byPause(set: ActionSet, pos: number): ActionDef[] {
        return Object.values(set.actions).filter((a) => a.pauses.includes(pos))
    }
}
