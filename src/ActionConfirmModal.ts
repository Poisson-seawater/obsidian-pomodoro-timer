import { App, Modal, Setting } from 'obsidian'
import type { ActionDef } from 'ActionStore'
import type { LogResult } from 'ActionLog'

export default class ActionConfirmModal extends Modal {
    private actions: ActionDef[]

    private done: Record<string, boolean>

    private resolver?: (results: LogResult[]) => void

    private settled = false

    constructor(app: App, actions: ActionDef[]) {
        super(app)
        this.actions = actions
        this.done = {}
        for (const a of actions) {
            this.done[a.id] = false
        }
    }

    public open(): Promise<LogResult[]> {
        super.open()
        return new Promise((resolve) => {
            this.resolver = resolve
        })
    }

    onOpen() {
        const { contentEl, titleEl } = this
        titleEl.setText('Action faite ?')
        contentEl.addClass('pomodoro-action-modal')

        for (const action of this.actions) {
            new Setting(contentEl).setName(action.label).addToggle((toggle) => {
                toggle.setValue(false)
                toggle.onChange((value) => {
                    this.done[action.id] = value
                })
            })
        }

        new Setting(contentEl).addButton((button) => {
            button.setButtonText('Valider')
            button.setCta()
            button.onClick(() => {
                this.settle()
                this.close()
            })
        })
    }

    onClose() {
        // Closing without validating leaves every action at "not done".
        this.settle()
        this.contentEl.empty()
    }

    private settle() {
        if (this.settled) {
            return
        }
        this.settled = true
        const results: LogResult[] = this.actions.map((a) => ({
            id: a.id,
            label: a.label,
            done: this.done[a.id] ?? false,
        }))
        this.resolver?.(results)
    }
}
