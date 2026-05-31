import type PomodoroTimerPlugin from 'main'
import { Notice } from 'obsidian'
import ActionStore, { type ActionDef } from 'ActionStore'
import ActionLog from 'ActionLog'
import ActionConfirmModal from 'ActionConfirmModal'
import { advance, clampPosition } from 'actionUtils'

type Mode = 'WORK' | 'BREAK'

export default class PomodoroActions {
    private plugin: PomodoroTimerPlugin

    private store: ActionStore

    private log: ActionLog

    // Pause annoncée en attente de confirmation. Non persisté : un redémarrage
    // en pleine pause annule la confirmation (par conception).
    private pending: { pos: number; actions: ActionDef[] } | null = null

    private clamped = false

    constructor(plugin: PomodoroTimerPlugin) {
        this.plugin = plugin
        this.store = new ActionStore(plugin)
        this.log = new ActionLog(plugin)
    }

    // Appelé par Timer.timeup() et Timer.toggleMode() avec le mode du segment
    // qui vient de se terminer (avant le flip de endSession).
    public async onSegmentEnd(endedMode: Mode): Promise<void> {
        const settings = this.plugin.getSettings()
        if (!settings.enableActions) {
            this.pending = null
            return
        }

        if (endedMode === 'WORK') {
            // On entre en pause : annoncer l'action de la pause qui s'ouvre.
            const isLongBreak = settings.dailyCompletedCount > 0 && settings.dailyCompletedCount % 4 === 0
            if (settings.breakLen === 0 && !isLongBreak) {
                return
            }
            const set = await this.store.load()
            this.ensureClamped(set.cycleLength)
            const next = advance(
                this.plugin.getSettings().cyclePosition,
                set.cycleLength,
            )
            this.plugin.updateSettings({ cyclePosition: next })
            const acts = this.store.byPause(set, next)
            if (acts.length > 0) {
                this.pending = { pos: next, actions: acts }
            } else {
                this.pending = null
            }
        } else {
            // On sort d'une pause : confirmer les actions annoncées.
            if (this.pending && this.pending.actions.length > 0) {
                const modal = new ActionConfirmModal(
                    this.plugin.app,
                    this.pending.actions,
                )
                const results = await modal.open()
                await this.log.append(this.pending.pos, results)
            }
            this.pending = null
        }
    }

    public getPendingActionLabel(): string | null {
        if (this.pending && this.pending.actions.length > 0) {
            return this.pending.actions.map((a) => a.label).join(', ')
        }
        return null
    }

    public cancelPending(): void {
        this.pending = null
    }

    public async showTotals(): Promise<void> {
        const totals = await this.log.totals()
        const entries = Object.entries(totals)
        if (entries.length === 0) {
            new Notice('Pomodoro actions: aucune action enregistrée')
            return
        }
        const text = entries.map(([id, n]) => `${id}: ${n}`).join('\n')
        new Notice(`Actions faites:\n${text}`)
    }

    private ensureClamped(cycleLength: number) {
        if (this.clamped) {
            return
        }
        this.clamped = true
        const cur = this.plugin.getSettings().cyclePosition
        const clamped = clampPosition(cur, cycleLength)
        if (clamped !== cur) {
            this.plugin.updateSettings({ cyclePosition: clamped })
        }
    }

    public destroy(): void {
        this.pending = null
    }
}
