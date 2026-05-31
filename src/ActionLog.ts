import type PomodoroTimerPlugin from 'main'
import { TFile, moment, normalizePath } from 'obsidian'
import { csvEscape, parseCsvRow } from 'actionUtils'

export type LogResult = {
    id: string
    label: string
    done: boolean
}

const HEADER = 'date,time,pause_pos,action_id,action_label,done'

export default class ActionLog {
    private plugin: PomodoroTimerPlugin

    constructor(plugin: PomodoroTimerPlugin) {
        this.plugin = plugin
    }

    private filePath(): string {
        const folder = this.plugin.getSettings().actionsFolder || 'Pomodoro'
        return normalizePath(`${folder}/pomodoro-log.csv`)
    }

    private async ensureFile(): Promise<TFile | void> {
        const path = this.filePath()
        let file = this.plugin.app.vault.getAbstractFileByPath(path)
        if (!file) {
            try {
                file = await this.plugin.app.vault.create(path, HEADER)
            } catch (e) {
                return
            }
        }
        return file instanceof TFile ? file : undefined
    }

    public async append(pausePos: number, results: LogResult[]): Promise<void> {
        if (results.length === 0) {
            return
        }
        const file = await this.ensureFile()
        if (!file) {
            return
        }
        const date = moment().format('YYYY-MM-DD')
        const time = moment().format('HH:mm')
        const lines = results
            .map(
                (r) =>
                    `${date},${time},${pausePos},${csvEscape(r.id)},${csvEscape(
                        r.label,
                    )},${r.done ? 'yes' : 'no'}`,
            )
            .join('\n')
        await this.plugin.app.vault.append(file, `\n${lines}`)
    }

    public async totals(): Promise<Record<string, number>> {
        const totals: Record<string, number> = {}
        const path = this.filePath()
        const file = this.plugin.app.vault.getAbstractFileByPath(path)
        if (!(file instanceof TFile)) {
            return totals
        }
        const raw = await this.plugin.app.vault.read(file)
        const rows = raw.split('\n')
        for (let i = 1; i < rows.length; i++) {
            const line = rows[i].replace(/\r$/, '')
            if (!line) {
                continue
            }
            const row = parseCsvRow(line)
            if (row.length < 6) {
                continue
            }
            const id = row[3]
            const done = row[5]
            if (done === 'yes') {
                totals[id] = (totals[id] ?? 0) + 1
            }
        }
        return totals
    }
}
